import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rng } from '../src/core/noise.js';
import { CHAT, COLORS, MOTION, PHASES, VERDICT_MS, packMotion } from '../src/net/protocol.js';
import { COOLDOWN, FIELD, POOL, START, TEAMS, fresh, rankAt, soloElo, teamElo, xpFor } from '../src/net/ranked.js';
import { rankedPay } from '../src/net/shop.js';
import { level, levels } from './server-kit.mjs';
import { pretendStore, service } from './ranked-kit.mjs';

const SIX = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve', 'Fay'];
// No limit to what one page may send, and phases that are over soon.
const WIDE = { rate: 1e9, burst: 1e9 }, OPEN = { talk: WIDE, motion: WIDE, abuse: WIDE, guess: WIDE, enter: WIDE, sockets: 999 };
const FAST = { ...PHASES, found: { ms: 800 }, load: { ms: 2000 }, grid: { ms: 600 }, race: { ms: 20000 }, lobby: { ms: 4000 }, draw: { ms: 500 }, results: { ms: 2000 } };
const rated = (elo) => ({ ...fresh(), elo, peak: elo, rank: rankAt(elo), games: 50, placed: 3 });
const names = (c) => c.party.members.map((m) => m.name);
const errors = (c) => c.heard('error').map((m) => m.code);
const lines = (c) => c.heard('chat').flatMap((m) => m.lines).map((l) => `${l.n} ${l.name}: ${l.text}`);
const racer = (c, id = c.id) => c.match.ranked.racers.find((r) => r.id === id);
const about = (ms, wanted, what) => assert.ok(ms >= wanted && ms <= wanted + 300, `${what ?? 'it'} took ${ms} ms and not ${wanted}`);
// Nobody is left anywhere, once they have all gone.
const empty = ({ hub }) => assert.deepEqual([hub.people.size, hub.byId.size, hub.rooms.size, hub.ranked.parties.size, hub.ranked.seats.size], [0, 0, 0, 0, 0]);

// ---- who gets in ----

test('a guest is refused, whatever they ask of Ranked and whoever they say they are', () => {
  const s = service(), ann = s.pilot('Ann', { mode: 'team' }), guest = s.player(null), { code } = ann.party, heard = ann.got.length;
  guest.say('ranked', { mode: 'solo' });
  guest.say('ranked', { mode: 'team', code });
  guest.say('ranked', { mode: 'solo', account: 'Ann', player: 'Ann', id: 'Ann', token: ann.last('welcome').token });
  assert.deepEqual(errors(guest), Array(3).fill('account-required'));
  for (const [type, fields] of Object.entries({ ready: { on: true }, mode: { mode: 'solo' }, door: { on: false }, kick: { id: ann.id }, chat: { text: 'hello' }, emote: { index: 1 }, leave: {} })) guest.say(type, fields);
  s.pass(20000);
  assert.deepEqual([guest.party, guest.match, guest.last('gone')], [undefined, null, undefined]);
  assert.equal(ann.got.length, heard, 'nobody in there noticed');
  const ben = s.player('Ben');
  ben.say('ranked', { account: 'Ann', player: 'Ann', id: 'Ann' });
  assert.deepEqual([names(ben), names(ann)], [['Ben'], ['Ann']], 'an account named in a message counts for nothing');
});

test('a server without accounts says that there is no Ranked, and races go on', () => {
  const s = service({ store: null }), guest = s.player(null);
  guest.say('ranked', { mode: 'solo' });
  assert.equal(guest.last('error').code, 'ranked-off');
  guest.say('create');
  assert.equal(guest.match.phase, 'lobby');
});

const LOST = { 'signed out': (s, c) => { c.session = false; }, 'deleted the account': (s, c) => { s.store.all.delete(c.account); } };

test('whoever has signed out or deleted the account since is out as soon as they do something in the lobby', () => {
  for (const [what, lose] of Object.entries(LOST)) for (const [type, fields] of [['ready', { on: true }], ['ranked', {}], ['ranked', { mode: 'solo' }]]) {
    const s = service(), [ann, ben] = s.squad('Ann', 'Ben');
    lose(s, ben);
    ben.say(type, fields);
    assert.deepEqual([errors(ben), names(ann)], [['account-required'], ['Ann']], `${what}, ${type}`);
    ben.say('ready', { on: true });
    s.pass(15000);
    assert.equal(ben.match, null);
    assert.equal(s.hub.ranked.seats.size, 1);
  }
});

test('whoever signs out while searching is not taken along, and holds nobody up', () => {
  for (const [what, lose] of Object.entries(LOST)) {
    const s = service(), [ann, ben, cat] = ['Ann', 'Ben', 'Cat'].map((name) => s.pilot(name));
    s.ready(ann);
    s.pass(1000);
    s.ready(ben, cat);
    lose(s, ben);
    s.pass(11500);
    assert.deepEqual([errors(ben), ben.match], [['account-required'], null], what);
    assert.ok(ann.match && ann.match.code === cat.match.code, 'the others fly without them');
    assert.equal(s.hub.rooms.size, 1, 'and no match was opened for nobody');
    assert.deepEqual(s.log, []);
  }
});

test('a party that loses somebody at the last moment is asked again before it flies without them', () => {
  const s = service(), dan = s.pilot('Dan', { mode: 'team' }), [ann, ben] = s.squad('Ann', 'Ben'), eve = s.pilot('Eve', { mode: 'team' });
  s.ready(dan, ann, ben, eve);
  ann.session = false;
  s.pass(20000);
  assert.ok(dan.match && dan.match.code === eve.match.code);
  assert.deepEqual([errors(ann), names(ben), ben.match, ben.party.queue, ben.me.ready], [['account-required'], ['Ben'], null, null, false]);
});

// ---- parties ----

test('whoever has the code walks in, until the party is closed or full', () => {
  const s = service(), ann = s.pilot('Ann'), { code } = ann.party;
  assert.match(code, /^[A-Z]{4}$/);
  assert.deepEqual([ann.party.mode, ann.party.open, ann.party.leader, ann.party.maps], ['solo', true, ann.id, [5, 6, 7]]);
  const ben = s.pilot('Ben', { code: ` ${code.toLowerCase()} ` });
  assert.deepEqual(ben.party, ann.party);
  assert.deepEqual([names(ann), ann.party.mode], [['Ann', 'Ben'], 'team'], 'solo is flown alone, so it is a team now');
  ann.say('door', { on: false });
  const cat = s.pilot('Cat', { mode: 'team', code });
  assert.deepEqual([errors(cat), names(cat), names(ann)], [['party-closed'], ['Cat'], ['Ann', 'Ben']], 'whoever is refused has a party of their own');
  ann.say('door', { on: true });
  cat.say('ranked', { code });
  assert.deepEqual(names(ann), ['Ann', 'Ben', 'Cat']);
  const dan = s.pilot('Dan', { code });
  dan.say('ranked', { code: 'ZZZZ' });
  assert.deepEqual([errors(dan), names(dan), names(ann)], [['party-full', 'no-party'], ['Dan'], ['Ann', 'Ben', 'Cat']]);
  assert.equal(s.hub.ranked.parties.size, 2, 'nothing is left of the parties they came from');
});

test('everybody hears of everybody, and of what they change', () => {
  const s = service(), [ann, ben] = [s.pilot('Ann', { mode: 'team', xp: 450, solo: rated(1300) }), s.player('Ben')];
  ben.say('ranked', { code: ann.party.code });
  const { look, ...me } = ben.party.members[0];
  assert.deepEqual(me, { id: ann.id, name: 'Ann', color: 0, banner: 'first-flight', xp: 450, solo: rated(1300), team: fresh(), ready: false, online: true, racing: false, rest: null });
  ben.say('profile', { name: 'Benny', color: 3, look: { skin: 'frost', crest: 'halo', scarf: 'dots' } });
  const { name, color, look: { skin, crest, scarf } } = ann.party.members[1];
  assert.deepEqual([name, color, skin, crest, scarf], ['Benny', 3, 'frost', 'halo', 'dots']);
  s.store.all.get('Ben').banner = 'dawn';
  ben.say('ranked');
  assert.equal(ann.party.members[1].banner, 'dawn', 'asking again reads the account again');
  const said = ann.heard('party').length;
  ben.say('ranked');
  s.pass(3000);
  assert.equal(ann.heard('party').length, said, 'and when nothing is new the others hear nothing');
});

test('whoever has been there longest leads, and nobody else picks the mode, holds the door or takes somebody out', () => {
  const s = service(), [ann, ben, cat] = s.squad('Ann', 'Ben', 'Cat'), { token } = ann.last('welcome');
  for (const [type, fields] of [['door', { on: false }], ['kick', { id: cat.id }], ['kick', { id: ann.id }], ['mode', { mode: 'solo' }]]) ben.say(type, fields);
  assert.deepEqual([cat.party.leader, cat.party.open, cat.party.mode, names(cat), errors(ben)], [ann.id, true, 'team', ['Ann', 'Ben', 'Cat'], []]);
  ann.cut();
  assert.deepEqual([ben.party.leader, ben.party.members[0].online], [ben.id, false], 'the next one, while their line is down');
  ben.say('door', { on: false });
  assert.equal(cat.party.open, false);
  const back = s.player('Ann', { token });
  assert.deepEqual([cat.party.leader, back.id], [ann.id, ann.id]);
  back.say('leave');
  assert.deepEqual([names(cat), cat.party.leader], [['Ben', 'Cat'], ben.id], 'and for good once they are gone');
});

test('somebody who is taken out has a party of their own again, also when their line is down', () => {
  const s = service(), [ann, ben, cat] = s.squad('Ann', 'Ben', 'Cat');
  ann.say('kick', { id: ben.id });
  assert.deepEqual([errors(ben), names(ben), names(ann)], [['kicked'], ['Ben'], ['Ann', 'Cat']]);
  cat.cut();
  ann.say('kick', { id: cat.id });
  assert.deepEqual(names(ann), ['Ann']);
  const again = s.player('Cat', { token: cat.last('welcome').token });
  assert.deepEqual(names(again), ['Cat']);
  for (const id of [ann.id, ben.id, 200]) ann.say('kick', { id });
  assert.deepEqual([names(ann), names(ben)], [['Ann'], ['Ben']], 'nobody takes out themselves, or somebody elsewhere');
  assert.deepEqual(s.log, []);
});

test('leaving a party leads back to being alone, and two who leave in the same moment are both still in Ranked', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben'), { code } = ann.party;
  ann.say('leave');
  ben.say('leave');
  assert.deepEqual([names(ann), names(ben), ben.party.leader, ann.last('gone'), ben.last('gone')], [['Ann'], ['Ben'], ben.id, undefined, undefined]);
  assert.deepEqual([ann.party.code === code, ben.party.code], [false, code]);
  about(s.find(ann, ben), 12000);
  for (const c of [ann, ben]) c.cut(true);
  empty(s);
});

test('a line that breaks in the lobby leaves the seat for three minutes, closing the page takes it at once', () => {
  const s = service(), [ann, ben, cat] = s.squad('Ann', 'Ben', 'Cat');
  ben.cut();
  s.pass(170000);
  assert.deepEqual(names(ann), ['Ann', 'Ben', 'Cat']);
  s.pass(11000);
  assert.deepEqual(names(ann), ['Ann', 'Cat']);
  cat.cut(true);
  assert.deepEqual(names(ann), ['Ann']);
  ann.cut();
  s.pass(181000);
  empty(s);
});

test('solo is flown alone, so a party cannot switch to it', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben');
  ann.say('mode', { mode: 'solo' });
  assert.deepEqual([errors(ann), ann.party.mode], [['party-busy'], 'team']);
  ann.say('ranked', { mode: 'solo' });
  assert.deepEqual([errors(ann), ann.party.mode], [['party-busy'], 'team'], 'a page that comes back says the mode it had, and somebody may have joined since');
  ben.say('leave');
  ann.say('mode', { mode: 'solo' });
  assert.deepEqual([ann.party.mode, ben.party.mode], ['solo', 'team']);
});

test('what is said in a party stays there, and whoever joins can read it', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben'), eve = s.pilot('Eve', { mode: 'team' }), heard = eve.got.length;
  ann.say('chat', { text: 'hello' });
  ben.say('chat', { text: 'hi' });
  ann.say('emote', { index: 2 });
  assert.deepEqual(lines(ann), ['1 Ann: hello', '2 Ben: hi']);
  assert.deepEqual([lines(ben), ben.heard('emote')], [lines(ann), [{ type: 'emote', id: ann.id, index: 2 }]]);
  const cat = s.pilot('Cat', { code: ann.party.code });
  assert.deepEqual(lines(cat), lines(ann));
  for (let i = 0; i < 9; i++) cat.say('chat', { text: `spam ${i}` });
  assert.equal(lines(ann).length, 2 + CHAT.burst);
  assert.equal(cat.last('hush').text, 'spam 8');
  assert.equal(eve.got.length, heard, 'the next party hears nothing of all this');
});

test('a party stays together through a race, and whoever joins meanwhile waits for the others', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben');
  s.find(ann, ben);
  const cat = s.pilot('Cat', { code: ann.party.code });
  assert.deepEqual(cat.party.members.map((m) => [m.name, m.racing]), [['Ann', true], ['Ben', true], ['Cat', false]]);
  cat.say('chat', { text: 'good luck' });
  cat.say('emote', { index: 1 });
  ann.say('chat', { text: 'keep left' });
  assert.deepEqual([lines(cat), lines(ben), ben.heard('emote')], [['1 Cat: good luck'], ['1 Ann: keep left'], []], 'the lobby and the match do not hear each other');
  cat.say('kick', { id: ann.id });
  s.ready(cat);
  s.pass(3000);
  assert.deepEqual([names(ann), cat.party.queue, cat.match], [['Ann', 'Ben', 'Cat'], null, null]);
  ben.say('ranked', { code: 'ZZZZ' });
  const other = s.pilot('Eve', { mode: 'team' });
  ben.say('ranked', { code: other.party.code });
  assert.deepEqual([errors(ben), names(ben)], [['no-party', 'racing'], ['Ann', 'Ben', 'Cat']], 'nobody changes parties in a race');
  const { token } = ann.last('welcome');
  ann.cut();
  const back = s.player('Ann', { token });
  assert.deepEqual(back.heard('chat').map((m) => [m.code, m.old, m.lines.length]), [[ann.match.code, true, 1]], 'also when a line comes back in the middle of the race');
  back.say('leave');
  assert.deepEqual([lines(back).at(-1), back.me.racing, back.party.members[1].racing], ['1 Cat: good luck', false, true], 'what was said is there when they are back');
  assert.deepEqual([back.last('chat').code, back.last('chat').old], [cat.party.code, true]);
});

// ---- ready, and the search ----

test('the search begins once everybody is ready, and any change calls it off', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben'), searches = () => ann.party.queue !== null, off = (what) => assert.deepEqual([searches(), ann.me.ready], [false, false], what);
  s.ready(ann);
  assert.equal(searches(), false, 'one of them is not');
  s.ready(ben);
  assert.equal(searches(), true);
  ben.say('ready', { on: false });
  assert.deepEqual([searches(), ann.me.ready], [false, true], 'anybody can call it off');
  const begin = (...all) => { s.ready(...all); assert.equal(searches(), true); };
  begin(ben);
  const cat = s.pilot('Cat', { code: ann.party.code });
  off('somebody joined');
  begin(ann, ben, cat);
  cat.say('leave');
  off('somebody left');
  begin(ann, ben);
  ann.say('kick', { id: ben.id });
  off('somebody was taken out');
  begin(ann);
  ann.say('mode', { mode: 'solo' });
  off('another mode');
  begin(ann);
  ann.say('door', { on: false });
  ann.say('ready', { on: true });
  ann.say('ranked', { mode: 'solo' });
  assert.equal(searches(), true, 'what changes nothing about the race does not');
  assert.equal(ann.party.queue.since, s.now);
});

test('a search waits eight seconds for a line that broke, and goes on from where it was', () => {
  const s = service(), [ann, ben, cat] = s.squad('Ann', 'Ben', 'Cat'), back = () => s.player('Ben', { token: ben.last('welcome').token });
  s.ready(ann, ben, cat);
  const { since } = ann.party.queue;
  s.pass(5000);
  ben.cut();
  s.pass(7800);
  assert.deepEqual([ann.party.queue.since, ann.match], [since, null], 'nobody flies without the one who is away, also when the time is up');
  back();
  s.pass(300);
  assert.equal(ann.match.phase, 'found', 'and nobody has waited twice');

  const slow = service(), [dan, eve] = slow.squad('Dan', 'Eve');
  slow.ready(dan, eve);
  eve.cut();
  slow.pass(7900);
  assert.notEqual(dan.party.queue, null);
  slow.pass(400);
  assert.deepEqual([dan.party.queue, dan.me.ready], [null, false]);
});

test('whoever is back in time and had said that they are ready does not have to say it again', () => {
  const s = service(), [ann, ben, cat] = s.squad('Ann', 'Ben', 'Cat');
  s.ready(ann, ben);
  ben.cut();
  s.ready(cat);
  assert.deepEqual([ann.party.queue, ann.party.members.map((m) => m.ready)], [null, [true, true, true]], 'everybody is ready, and one of them is not here');
  s.player('Ben', { token: ben.last('welcome').token });
  assert.equal(ann.party.queue.since, s.now);
});

test('alone you fly against five AI racers after 12 seconds', () => {
  for (const mode of ['solo', 'team']) {
    const s = service(), ann = s.pilot('Ann', { mode });
    about(s.find(ann), 12000);
    assert.deepEqual([ann.match.ranked.mode, ann.match.ranked.racers.filter((r) => r.ai).length, ann.match.ranked.racers.length], [mode, 5, FIELD]);
  }
});

test('six people who want the same race have it at once', () => {
  for (const mode of ['solo', 'team']) {
    const s = service(), all = SIX.map((name) => s.pilot(name, { mode }));
    about(s.find(...all), 0);
    assert.equal(new Set(all.map((p) => p.match.code)).size, 1);
    assert.ok(all[0].match.ranked.racers.every((r) => !r.ai));
  }
});

test('the search reaches 150 points at first, 350 after five seconds and everywhere after nine', () => {
  for (const [off, ms] of [[150, 0], [151, 5000], [-350, 5000], [351, 9000], [1500, 9000]]) {
    const s = service(), five = SIX.slice(1).map((name) => s.pilot(name, { solo: rated(1000) })), ann = s.pilot('Ann', { solo: rated(1000 + off) });
    about(s.find(ann, ...five), ms, `somebody ${off} points away`);
  }
});

test('whoever has waited longest decides how far to look', () => {
  const s = service(), five = SIX.slice(1).map((name) => s.pilot(name, { solo: rated(1000) })), ann = s.pilot('Ann', { solo: rated(2100) });
  s.ready(...five);
  s.pass(9500);
  assert.equal(five[0].match, null);
  about(s.find(ann), 0, 'somebody who has only just come');
});

test('people in a hurry for different races never meet', () => {
  const s = service(), solo = SIX.slice(0, 3).map((name) => s.pilot(name)), team = SIX.slice(3).map((name) => s.pilot(name, { mode: 'team' }));
  about(s.find(...solo, ...team), 12000);
  for (const [mode, group] of [['solo', solo], ['team', team]]) assert.deepEqual([group[0].match.ranked.mode, group[0].match.ranked.racers.filter((r) => !r.ai).map((r) => r.name)], [mode, group.map((p) => p.last('party').members[0].name)]);
});

test('a party is never split, and sides have as many people each as that allows', () => {
  const teams = (c) => new Map(c.match.ranked.racers.map((r) => [r.name, r.team]));
  const duos = service(), pairs = [duos.squad('Ann', 'Ben'), duos.squad('Cat', 'Dan')], single = ['Eve', 'Fay'].map((name) => duos.pilot(name, { mode: 'team' }));
  about(duos.find(...single, ...pairs.flat()), 0, 'two duos and two alone');
  const at = teams(single[0]);
  assert.ok(at.get('Ann') === at.get('Ben') && at.get('Cat') === at.get('Dan') && at.get('Ann') !== at.get('Cat') && at.get('Eve') !== at.get('Fay'), JSON.stringify([...at]));
  const come = new Map(single[0].match.ranked.racers.map((r) => [r.name, r.party]));
  assert.ok(come.get('Ann') === come.get('Ben') && come.get('Ann') !== null && come.get('Ann') !== come.get('Cat') && come.get('Eve') === null, 'who came together is there for all to see');

  const trios = service(), [us, them] = [trios.squad('Ann', 'Ben', 'Cat'), trios.squad('Dan', 'Eve', 'Fay')];
  about(trios.find(...us, ...them), 0, 'two trios');
  assert.deepEqual(us.map((p) => racer(p).team), Array(3).fill(1 - racer(them[0]).team));

  const three = service(), [first, second, third] = [three.squad('Ann', 'Ben'), three.squad('Cat', 'Dan'), three.squad('Eve', 'Fay')];
  about(three.find(...first, ...second, ...third), 12000, 'three duos, who do not fit on two sides');
  assert.deepEqual([first, second, third].map((duo) => duo[0].match.code), ['#1', '#1', '#2']);
  assert.notEqual(racer(first[0]).team, racer(second[0]).team);
});

test('sides are as strong as each other, with people and with AI racers', () => {
  const mean = (list) => list.reduce((sum, v) => sum + v, 0) / list.length, side = (c, team, people) => c.match.ranked.racers.filter((r) => r.team === team && (!people || !r.ai)).map((r) => r.elo);
  const s = service(), four = [1600, 1500, 1100, 1000].map((elo, i) => s.pilot(SIX[i], { mode: 'team', team: rated(elo) }));
  s.find(...four);
  assert.deepEqual([0, 1].map((team) => mean(side(four[0], team, true))), [1300, 1300]);
  for (let seed = 1; seed <= 20; seed++) {
    const s = service({ seed }), trio = SIX.slice(0, 3).map((name) => { s.store.add(name, { team: rated(1200) }); return name; }), all = seed % 2 ? s.squad(...trio) : [s.pilot('Ann', { mode: 'team', team: rated(1200) })];
    s.find(...all);
    const [mine, theirs] = [racer(all[0]).team, 1 - racer(all[0]).team].map((team) => mean(side(all[0], team)));
    assert.ok(Math.abs(mine + (seed % 2 ? 40 : 0) - theirs) < 15, `${mine} against ${theirs}`);
  }
});

test('the lobby hears how the search goes', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben'), told = () => { const { reach, found } = ann.party.queue; return [reach, found]; };
  assert.equal(ann.party.queue, null);
  s.ready(ann, ben);
  const { since } = ann.party.queue;
  assert.deepEqual(ann.party.queue, { since: s.now, reach: 150, found: 2, fillsAt: s.now + 12000 }, 'from the first word on');
  const cat = s.pilot('Cat', { mode: 'team' }), dan = s.pilot('Dan', { mode: 'team', team: rated(1300) });
  s.ready(cat, dan);
  s.pass(300);
  assert.deepEqual([told(), cat.party.queue.found], [[150, 3], 3]);
  s.pass(5000);
  assert.deepEqual([told(), ann.party.queue.since], [[350, 4], since]);
  s.pass(4000);
  assert.deepEqual(told(), [null, 4], 'null is everywhere');
  dan.say('ready', { on: false });
  s.pass(300);
  assert.deepEqual(told(), [null, 3]);
  ben.say('ready', { on: false });
  assert.equal(ann.party.queue, null);
  s.ready(ben);
  assert.deepEqual(ann.party.queue, { since: s.now, reach: 150, found: 2, fillsAt: s.now + 12000 }, 'and a new search begins from the start');
});

// ---- the match ----

const phase = (s, c, wanted) => s.until(wanted, () => c.match.phase === wanted);
// Flies a match to its verdict. `home` get there one after the other, and the others hang in the air half way.
function fly(s, all, home = all) {
  s.start(...all);
  s.pass(9000);
  for (const c of all) if (!home.includes(c)) s.at(c, 300);
  for (const c of home) { s.home(c); s.pass(500); }
  s.until('the verdict', () => all.some((c) => c.match?.phase === 'results'));
}
// What the rules make of a race, from what everybody can see of it. `left` has the ids of those who went.
function sums(c, left = []) {
  const { results, ranked: { mode, racers, winner } } = c.match, order = results.map(({ id }) => ({ ...racers.find((r) => r.id === id), games: 50, left: left.includes(id) }));
  return mode === 'solo' ? soloElo(order) : teamElo(order, winner);
}

test('a match is found, loaded, flown and settled, and then the lobby is there again', () => {
  const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name));
  s.find(ann, ben);
  const { code, round, endsAt, open, host } = ann.match;
  assert.deepEqual([ann.match, ann.match.phase, endsAt - s.now, open, host], [ben.match, 'found', PHASES.found.ms, false, null]);
  assert.deepEqual([ann.me.racing, ann.me.ready, ann.party.queue], [true, false, null]);
  about(phase(s, ann, 'load'), PHASES.found.ms);
  ann.say('loaded', { round });
  ben.say('loaded', { round: round + 1 });
  s.pass(3000);
  assert.equal(ann.match.phase, 'load', 'Ben has not loaded this one yet');
  ben.say('loaded', { round });
  about(phase(s, ann, 'grid'), 0);
  assert.equal(ann.match.startAt, s.now + PHASES.grid.ms);
  about(phase(s, ann, 'race'), PHASES.grid.ms);
  s.pass(9000);
  s.home(ann);
  s.home(ben);
  phase(s, ann, 'results');
  assert.equal(ann.match.endsAt, s.now + VERDICT_MS);
  about(s.until('the lobby', () => !ann.match && !ben.match), VERDICT_MS);
  assert.deepEqual([ann.last('gone').reason, ben.last('gone').reason, ann.me.racing, s.hub.rooms.size], ['over', 'over', false, 0]);
  assert.equal(ann.got[ann.got.lastIndexOf(ann.last('gone')) + 1].type, 'party', 'and the party follows');
  about(s.find(ann, ben), 12000);
  assert.notEqual(ann.match.code, code);
});

test('a match says all that a custom room says, and `ranked` on top', () => {
  const s = service(), ann = s.pilot('Ann'), guest = s.player(null);
  guest.say('create');
  s.find(ann);
  const { ranked, ...room } = ann.match;
  assert.deepEqual(Object.keys(room).sort(), Object.keys(guest.match).sort());
  assert.deepEqual([room.type, room.tied, room.startAt, room.results, room.awards, room.maps], ['room', null, null, [], [], levels.maps]);
  assert.deepEqual(Object.keys(room.players[0]).sort(), [...Object.keys(guest.match.players[0]), 'team'].sort());
  assert.deepEqual(Object.keys(ranked).sort(), ['mode', 'racers', 'score', 'verdict', 'winner']);
});

test('a map that everybody has built while the match was found is not waited for, and a slow one is for 25 seconds', () => {
  const quick = service(), ann = quick.pilot('Ann');
  quick.find(ann);
  ann.say('loaded', { round: ann.match.round });
  phase(quick, ann, 'load');
  about(phase(quick, ann, 'grid'), 0);
  const slow = service(), [ben, cat] = slow.squad('Ben', 'Cat');
  slow.find(ben, cat);
  phase(slow, ben, 'load');
  ben.say('loaded', { round: ben.match.round });
  about(phase(slow, ben, 'grid'), 25000);
});

test('the racers, their sides and colours, the grid and the map are known from the start', () => {
  for (const mode of ['solo', 'team']) for (let seed = 1; seed <= 12; seed++) {
    const s = service({ seed }), all = SIX.slice(0, 1 + seed % 6).map((name) => s.pilot(name, { mode, color: 2 }));
    s.find(...all);
    const { players, grid, map, ranked: { racers, score, winner, verdict } } = all[0].match, sides = grid.map((id) => racer(all[0], id).team);
    assert.deepEqual([racers.length, score, winner, verdict], [FIELD, null, null, null]);
    assert.deepEqual([...grid].sort(), racers.map((r) => r.id).sort());
    assert.ok(levels.maps.includes(map));
    assert.equal(new Set(racers.map((r) => r.name)).size, FIELD);
    for (const r of racers) {
      const p = players.find((p) => p.id === r.id);
      assert.deepEqual([p.name, p.color, p.look, p.bot, p.team], [r.name, r.color, r.look, r.ai, r.team]);
      assert.deepEqual([r.ai, r.xp === null], Array(2).fill(!all.some((c) => c.id === r.id)), 'AI racers are marked');
      assert.deepEqual(Object.keys(r).sort(), ['ai', 'banner', 'color', 'elo', 'id', 'look', 'name', 'party', 'rank', 'team', 'xp'], 'and nobody hears whose account it is');
    }
    if (mode === 'solo') assert.deepEqual([new Set(racers.map((r) => r.color)).size, racers[0].color, ...sides], [FIELD, 2, ...Array(FIELD).fill(null)]);
    else {
      assert.ok(racers.every((r) => r.color === TEAMS[r.team].color));
      assert.deepEqual(sides, [0, 1, 2, 3, 4, 5].map((i) => (i % 2 ? 1 - sides[0] : sides[0])), 'the sides stand in turns');
    }
  }
});

test('AI racers are as good as the people, and nobody is worse than 400 or better than 2600', () => {
  for (const [elo, lo, hi] of [[1200, 1075, 1325], [100, 400, 400], [2900, 2350, 2600]]) for (const mode of ['solo', 'team']) {
    const s = service(), ann = s.pilot('Ann', { mode, [mode]: rated(elo) });
    s.find(ann);
    const crew = ann.match.ranked.racers.filter((r) => r.ai);
    assert.ok(crew.every((r) => r.elo >= lo && r.elo <= hi && r.rank === rankAt(r.elo)), `${elo}: ${crew.map((r) => r.elo)}`);
  }
});

test('alone everybody has AI racers of their own strength to chase and to hold off, however far apart they are', () => {
  for (const [ratings, each] of [[[700, 1700], [2, 2]], [[700, 1200, 1700], [1, 1, 1]], [[700, 1000, 1300, 1600], [1, 1, 0, 0]]]) {
    const s = service(), all = ratings.map((elo, i) => s.pilot(SIX[i], { solo: rated(elo) }));
    s.find(...all);
    const crew = all[0].match.ranked.racers.filter((r) => r.ai).map((r) => r.elo), near = (elo) => crew.filter((e) => Math.abs(e - elo) <= 125);
    assert.deepEqual([crew.length, ratings.map((elo) => near(elo).length)], [6 - ratings.length, each], `${ratings}: ${crew}`);
    ratings.forEach((elo, i) => { if (each[i] === 2) assert.ok(Math.min(...near(elo)) < elo - 90 && Math.max(...near(elo)) > elo + 90, `${elo}: ${near(elo)}`); });
  }
});

test('a weak account in the party does not lead to weak opponents', () => {
  const s = service();
  for (const [name, elo] of [['Ann', 1900], ['Ben', 1900], ['Cat', 100]]) s.store.add(name, { team: rated(elo) });
  const all = s.squad('Ann', 'Ben', 'Cat'), equal = s.pilot('Dan', { mode: 'team', team: rated(1300) });
  s.ready(...all, equal);
  s.pass(8000);
  assert.deepEqual([all[0].party.queue.found, equal.party.queue.found], [3, 1], 'they count as 1807 and not as 1340');
  equal.say('ready', { on: false });
  s.find(...all);
  const theirs = all[0].match.ranked.racers.filter((r) => r.ai).map((r) => r.elo);
  assert.ok(theirs.every((elo) => Math.abs(elo - 1807) < 80), `${theirs}`);
});

test('nobody can vote, start, change the bots, the rules, their name or their colour, or walk in', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben'), guest = s.player(null);
  s.find(ann, ben);
  for (const when of ['found', 'load', 'grid', 'race']) {
    phase(s, ann, when);
    const { match } = ann;
    for (const [type, fields] of Object.entries({ vote: { map: 6 }, start: {}, option: { bots: 'off' }, allow: { what: 'items', on: false }, profile: { name: 'Zed', color: 3, look: { skin: 'frost' } }, ready: { on: true } })) ann.say(type, fields);
    assert.deepEqual(ann.match, match, when);
    for (const code of [match.code, match.code.slice(1), '', ann.party.code]) guest.say('join', { code });
    assert.deepEqual([guest.match, new Set(errors(guest))], [null, new Set(['no-room'])]);
  }
  guest.say('quick');
  assert.notEqual(guest.match.code, ann.match.code);
  assert.equal(ann.me.name, 'Zed', 'the lobby shows the new name, the race the one it began with');
});

test('the map comes from the pool, and never twice in a row', () => {
  const s = service({ maps: { ...levels, maps: [1, 2, 5, 6, 12, 13] } }), ann = s.pilot('Ann'), flown = [];
  for (let i = 0; i < 9; i++) {
    s.find(ann);
    flown.push(ann.match.map);
    fly(s, [ann]);
    ann.say('leave');
  }
  assert.ok(flown.every((map, i) => POOL.includes(map) && map !== flown[i - 1]), `${flown}`);
  assert.deepEqual(new Set(flown), new Set([5, 6, 13]));
  assert.deepEqual(ann.party.maps, [5, 6, 13]);
});

test('whoever is home first and off to the next race does not get the same map again', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = service({ seed, queue: { fill: 1 } }), ann = s.pilot('Ann'), ben = s.pilot('Ben');
    s.find(ann, ben);
    const { map } = ann.match;
    s.start(ann, ben);
    s.pass(8000);
    s.home(ann);
    ann.say('leave');
    s.find(ann);
    assert.equal(s.store.filed.length, 0, 'the first race is still on');
    assert.notEqual(ann.match.map, map);
  }
});

test('"queue again" pressed twice, or as the verdict ends, is about the match and not about the party', () => {
  for (const people of [['Ann'], ['Ann', 'Ben']]) for (const twice of [false, true]) {
    const s = service(), all = s.squad(...people), [ann] = all;
    s.find(...all);
    fly(s, all);
    if (twice) ann.say('leave'); else s.until('the lobby', () => !ann.match);
    ann.say('leave');   // a second one, or one that was on its way
    s.ready(ann);
    assert.deepEqual([ann.last('gone').reason, names(ann), ann.me.ready, ann.party.queue !== null], [twice ? 'left' : 'over', people, true, people.length === 1]);
    s.pass(2000);
    ann.say('leave');
    assert.deepEqual([names(ann), s.hub.ranked.parties.size], [['Ann'], people.length], 'a moment later it is about the party again');
  }
});

// ---- the verdict ----

test('a solo race is settled by who came home when, and filed once', () => {
  const s = service(), all = SIX.map((name, i) => s.pilot(name, { solo: rated(1000 + i * 40), xp: 100 })), [ann] = all;
  s.find(...all);
  fly(s, all, all.slice(0, 5));
  const { map, results, awards, ranked: { verdict, score, winner } } = ann.match, deltas = sums(ann);
  assert.deepEqual(results.map((r) => [r.id, r.place, r.time !== null, r.gained]), all.map((c, i) => [c.id, i + 1, i < 5, 0]));
  assert.deepEqual([score, winner, awards], [null, null, []]);
  s.pass(300);
  all.forEach((c, i) => {
    const { delta, before, after, xp, left } = verdict[c.id], good = i < 3;
    assert.deepEqual([delta, before, after.elo, left], [deltas.get(c.id), rated(1000 + i * 40), 1000 + i * 40 + delta, false]);
    assert.deepEqual([after.games, after.wins, after.podiums, after.streak], [51, Number(i === 0), Number(good), good ? 1 : -1]);
    assert.deepEqual(xp, { before: 100, after: 100 + [140, 100, 90, 80, 70, 25][i] });
    assert.deepEqual([c.me.solo, c.me.xp], [after, xp.after], 'and the lobby shows it');
  });
  s.pass(VERDICT_MS + 5000);
  const [{ racers, ...match }, ...more] = s.store.filed;
  assert.deepEqual([match, more], [{ mode: 'solo', map, score: null }, []]);
  assert.deepEqual(racers.map((r) => r.player), SIX);
  assert.deepEqual(racers[0], { player: 'Ann', name: 'Ann', team: null, place: 1, time: results[0].time, elo: 1000, delta: deltas.get(ann.id), won: true, podium: true, good: true, left: false, xp: 140, coins: rankedPay({ place: 1, home: true, won: true }) });
});

test('what a race has paid is for the pilot alone, also when their line is down at the end', () => {
  const s = service(), all = SIX.map((name) => s.pilot(name)), [ann, ben] = all;
  s.find(...all);
  s.start(...all);
  const token = ben.last('welcome').token, cat = all[2];
  s.home(ann);
  s.home(ben);
  s.pass(200);
  ben.cut();
  s.home(cat);
  s.until('the verdict', () => ann.match.phase === 'results');
  const pay = rankedPay({ place: 1, home: true, won: true });
  assert.deepEqual(ann.heard('earned'), [{ type: 'earned', why: 'ranked', earned: pay, parts: [{ why: 'ranked', what: null, amount: pay }], coins: pay }]);
  assert.deepEqual(s.store.filed[0].racers.map((r) => r.coins), [1, 2, 3, 4, 5, 6].map((place) => rankedPay({ place, home: place <= 3, won: place === 1 })));
  for (const c of all) assert.ok(!c.got.some((m) => m.type === 'room' && /coins/.test(JSON.stringify(m))), 'nobody sees what the others have');
  const back = s.player('Ben', { token });
  assert.deepEqual(back.heard('earned').map((m) => m.earned), [rankedPay({ place: 2, home: true })], 'whoever comes back in time still hears of it');
  back.say('leave');
  s.pass(3000);
  back.cut();
  assert.deepEqual(s.player('Ben', { token: back.last('welcome').token }).heard('earned'), [], 'and once they have left that race it is over');
});

test('a team race is settled by the points of both sides', () => {
  const s = service(), all = SIX.map((name) => s.pilot(name, { mode: 'team', team: rated(1200) })), [ann] = all;
  s.find(...all);
  // One side first, fifth and sixth, the other second, third and fourth.
  const [ours, theirs] = [0, 1].map((team) => all.filter((c) => racer(c).team === team)), order = [ours[0], ...theirs, ...ours.slice(1)];
  fly(s, all, order);
  const { results, ranked: { score, winner, verdict } } = ann.match;
  assert.deepEqual([results.map((r) => r.id), results.map((r) => r.gained), score, winner], [order.map((c) => c.id), [10, 8, 6, 4, 2, 1], [13, 18], 1]);
  assert.deepEqual(order.map((c) => verdict[c.id].delta), [-18, 26, 26, 26, -30, -30]);
  assert.deepEqual(order.map((c) => { const { after, xp } = verdict[c.id]; return [after.wins, after.podiums, after.streak, xp.after]; }), [[0, 1, -1, 110], [1, 1, 1, 130], [1, 1, 1, 120], [1, 0, 1, 110], [0, 0, -1, 70], [0, 0, -1, 60]]);
  assert.deepEqual([s.store.filed[0].mode, s.store.filed[0].score, s.store.filed[0].racers.map((r) => r.won)], ['team', [13, 18], [false, true, true, true, false, false]]);
  assert.deepEqual(ann.me.solo, fresh(), 'the other rating has nothing to do with it');
});

test('AI racers are in the results and in what is filed, but nothing happens to them', () => {
  const s = service(), ann = s.pilot('Ann', { solo: rated(1000) });
  s.find(ann);
  fly(s, [ann]);
  const { results, ranked: { racers, verdict } } = ann.match;
  assert.equal(results.length, FIELD);
  assert.deepEqual(Object.keys(verdict), [String(ann.id)]);
  assert.equal(verdict[ann.id].delta, sums(ann).get(ann.id));
  assert.deepEqual(s.store.filed[0].racers.map((r) => [r.player, r.name, r.xp > 0]), results.map(({ id }) => (id === ann.id ? ['Ann', 'Ann', true] : [null, racers.find((r) => r.id === id).name, false])));
});

test('the third race shows the rank, and the lobby and the next match know it', () => {
  const s = service(), ann = s.pilot('Ann'), seen = [];
  for (let i = 0; i < 4; i++) {
    s.find(ann);
    seen.push(racer(ann).rank);
    fly(s, [ann]);
    ann.say('leave');
  }
  assert.deepEqual(seen, [null, null, null, seen[3]]);
  assert.equal(typeof seen[3], 'number');
  assert.equal(ann.me.solo.rank, rankAt(ann.me.solo.elo));
});

test('a store that breaks while filing costs one line in the log and nobody their lobby', () => {
  const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name)), { settle } = s.store;
  s.store.settle = () => { throw new Error('disk full\nat 100%'); };
  s.find(ann, ben);
  fly(s, [ann, ben]);
  assert.deepEqual([ann.match.ranked.verdict, ann.match.results.length], [{}, FIELD], 'the places are there, the points are not');
  s.pass(VERDICT_MS + 5000);
  assert.deepEqual([ann.last('gone').reason, ann.me.racing, ann.me.solo, s.hub.rooms.size], ['over', false, fresh(), 0]);
  assert.equal(s.log.length, 1);
  assert.doesNotMatch(s.log[0], /\n/);
  s.store.settle = settle;
  s.find(ann, ben);
  fly(s, [ann, ben]);
  assert.equal(s.store.filed.length, 1, 'and the next race counts again');
});

test('a store that cannot be read calls the search off and does not fill the log', () => {
  const s = service(), ann = s.pilot('Ann'), { flown } = s.store;
  s.store.flown = () => { throw new Error('disk'); };
  s.ready(ann);
  s.pass(60000);
  assert.deepEqual([ann.match, ann.party.queue, ann.me.ready, s.log.length], [null, null, false, 1]);
  s.store.flown = flown;
  about(s.find(ann), 12000);
});

// ---- leaving ----

test('leaving before the line is last place and some points on top, from the moment the match is found', () => {
  for (const when of ['found', 'load', 'grid', 'race']) {
    const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name, { solo: rated(1000) }));
    s.find(ann, ben);
    for (const c of [ann, ben]) c.say('loaded', { round: c.match.round });
    phase(s, ann, when);
    ann.say('leave');
    assert.deepEqual([ann.last('gone').reason, ann.me.racing, ann.me.rest], ['left', false, s.now + 60000], when);
    assert.ok(!ben.match.players.some((p) => p.id === ann.id) && racer(ben, ann.id), 'out of the room, not out of the race');
    phase(s, ben, 'race');
    s.pass(9000);
    s.home(ben);
    phase(s, ben, 'results');
    const { delta, left, xp } = ben.match.ranked.verdict[ann.id];
    assert.deepEqual([ben.match.results.at(-1).id, left, xp.after, delta], [ann.id, true, 0, sums(ben, [ann.id]).get(ann.id)]);
    assert.ok(delta < -30, `${delta}`);
    s.pass(300);
    assert.equal(ann.me.solo.elo, 1000 + delta, 'and the lobby shows it');
  }
});

test('there is no way around a loss', () => {
  const ways = {
    'says so': (s, c) => c.say('leave'), 'closes the page': (s, c) => c.cut(true), 'pulls the plug': (s, c) => c.cut(),
    'opens a lobby': (s, c) => c.say('create'), 'races with whoever is online': (s, c) => c.say('quick'), 'signs out and goes': (s, c) => { c.session = false; c.say('ranked'); c.cut(); },
  };
  for (const [what, go] of Object.entries(ways)) {
    const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name, { solo: rated(1000) }));
    s.find(ann, ben);
    const { id } = ann;
    s.start(ann, ben);
    s.pass(9000);
    go(s, ann);
    s.home(ben);
    phase(s, ben, 'results');
    assert.deepEqual([ben.match.ranked.verdict[id].left, s.store.all.get('Ann').solo.elo < 970], [true, true], `whoever ${what}`);
    const again = s.pilot('Ann');
    if (again.match) again.say('leave');   // back in time to see how it went
    s.ready(again);
    assert.equal(again.last('error').code, 'cooldown', `whoever ${what}`);
    assert.deepEqual([again.match, s.store.filed.length], [null, 1]);
  }
});

test('after their own finish everybody may go, and the race counts all the same', () => {
  const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name));
  s.find(ann, ben);
  s.start(ann, ben);
  s.pass(9000);
  s.home(ann);
  ann.say('leave');
  assert.deepEqual([ann.last('gone').reason, ann.me.rest], ['left', null]);
  s.pass(1000);
  s.home(ben);
  phase(s, ben, 'results');
  s.pass(300);
  const { left, delta } = ben.match.ranked.verdict[ann.id];
  assert.deepEqual([ben.match.results[0].id, left, ann.me.solo.elo], [ann.id, false, START + delta]);
  ben.say('leave');
  assert.deepEqual([ben.me.rest, s.store.filed.length, s.hub.rooms.size], [null, 1, 0]);
  s.find(ann, ben);
});

test('when everybody has gone the race is settled on the spot, and whoever went first is last', () => {
  for (const when of ['found', 'race']) {
    const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name));
    s.find(ann, ben);
    for (const c of [ann, ben]) c.say('loaded', { round: c.match.round });
    phase(s, ann, when);
    ann.say('leave');
    assert.equal(s.store.filed.length, 0);
    ben.say('leave');
    assert.deepEqual([s.hub.rooms.size, s.store.filed.length], [0, 1]);
    assert.deepEqual(s.store.filed[0].racers.map((r) => [r.player, r.left]), [...Array(4).fill([null, false]), ['Ben', true], ['Ann', true]]);
    s.pass(100000);
    assert.equal(s.store.filed.length, 1);
  }
});

test('whoever loses the line has a minute to come back to their race, in the same tab or in a new one', () => {
  for (const back of [(s, token) => s.player('Ann', { token }), (s) => s.pilot('Ann')]) {
    const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name));
    s.find(ann, ben);
    s.start(ann, ben);
    s.pass(4000);
    s.at(ann, 245);
    ann.say('gate', { index: 0, t: 3 });
    ann.say('grab', { index: 0 });
    const { kind } = ann.last('item'), { id, token } = ann.last('welcome'), online = () => ben.match.players.find((p) => p.id === id).online;
    ann.cut();
    assert.equal(online(), false);
    s.pass(6000);
    const again = back(s, token);
    assert.deepEqual([again.id, again.match.code, online(), again.me.racing, names(again)], [id, ben.match.code, true, true, ['Ann']]);
    again.say('loaded', { round: again.match.round });
    assert.deepEqual(again.last('resume'), { type: 'resume', gates: 1, item: kind }, 'with the gates and the relic they had');
    s.pass(3000);
    s.home(again);
    s.home(ben);
    phase(s, ben, 'results');
    assert.deepEqual([ben.match.ranked.verdict[id].left, again.me.rest, s.hub.ranked.seats.size], [false, null, 2]);
  }
});

test('whoever is not there at the end without having finished has left', () => {
  const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name)), { id, token } = ann.last('welcome');
  s.find(ann, ben);
  s.start(ann, ben);
  s.pass(5000);
  ann.cut();
  s.pass(4000);
  s.home(ben);
  phase(s, ben, 'results');
  assert.deepEqual([ben.match.results.at(-1).id, ben.match.ranked.verdict[id].left], [id, true]);
  const again = s.player('Ann', { token });
  assert.deepEqual([again.match.phase, again.me.rest], ['results', s.now + 60000], 'whoever comes too late still sees how it went');
});

test('after a minute the seat is given up, in the race and in the lobby', () => {
  const s = service({ phases: { ...PHASES, found: { ms: 45000 } } }), [ann, ben] = s.squad('Ann', 'Ben'), { id } = ann;
  s.find(ann, ben);
  ann.cut();
  s.pass(59000);
  assert.ok(ben.match.players.some((p) => p.id === id));
  s.pass(1500);
  assert.ok(!ben.match.players.some((p) => p.id === id));
  assert.deepEqual([names(ben), s.pilot('Ann').me.rest], [['Ben'], s.now + 60000 - 500]);
});

test('when every line breaks at once everybody has their minute, and nobody is punished for the network', () => {
  const s = service(), all = SIX.map((name) => s.pilot(name)), tokens = all.map((c) => c.last('welcome').token);
  s.find(...all);
  s.start(...all);
  s.pass(5000);
  for (const c of all) c.cut();
  s.pass(20000);
  const again = SIX.map((name, i) => s.player(name, { token: tokens[i] }));
  assert.ok(again.every((c) => c.match?.phase === 'race' && c.me.rest === null));
  for (const c of again) { s.home(c); s.pass(200); }
  phase(s, again[0], 'results');
  assert.ok(Object.values(again[0].match.ranked.verdict).every((v) => !v.left));
});

test('the race waits for somebody whose line is down, as long as the last call lasts', () => {
  const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name)), { id, token } = ben.last('welcome');
  s.find(ann, ben);
  s.start(ann, ben);
  s.until('the AI racers', () => ann.heard('finish').length === 4);
  ben.cut();
  s.home(ann);
  s.pass(5000);
  const again = s.player('Ben', { token });
  assert.equal(again.match.phase, 'race');
  s.home(again);
  phase(s, ann, 'results');
  assert.deepEqual([ann.match.ranked.verdict[id].left, ann.match.results.at(-1).id, ann.match.results.at(-1).time !== null], [false, id, true]);
});

test('every race that is left makes the next search wait longer, and after six quiet hours it is forgotten', () => {
  const s = service();
  let ann = s.pilot('Ann');
  const leave = () => { s.find(ann); ann.say('leave'); return ann.me.rest - s.now; };
  for (const seconds of [...COOLDOWN, COOLDOWN.at(-1)]) {
    assert.equal(leave(), seconds * 1000);
    s.pass(seconds * 1000 - 5000);
    s.ready(ann);
    assert.deepEqual([ann.last('error').code, ann.party.queue], ['cooldown', null]);
    assert.match(ann.last('error').text, /\b5 s/);
    s.pass(5300);
    assert.equal(ann.me.rest, null, 'and the lobby hears when it is over');
  }
  // Going away does not make it shorter.
  assert.equal(leave(), 600000);
  ann.cut(true);
  assert.equal((ann = s.pilot('Ann')).me.rest, s.now + 600000);
  s.skip(5.9 * 3600000);
  ann = s.pilot('Ann');
  assert.equal(leave(), 600000);
  s.skip(6.1 * 3600000);
  ann = s.pilot('Ann');
  assert.equal(leave(), 60000);
});

test('somebody who may not search yet keeps their party from it', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben');
  s.find(ann, ben);
  ann.say('leave');
  ben.say('leave');
  s.pass(30000);
  const cat = s.pilot('Cat', { mode: 'team' });
  ann.say('ranked', { code: cat.party.code });
  s.ready(cat, ann);
  assert.deepEqual([errors(ann), cat.party.queue], [['cooldown'], null]);
  s.pass(31000);
  s.ready(ann);
  assert.notEqual(cat.party.queue, null);
});

test('in a team those who were left behind lose half, but not if they came together', () => {
  const s = service(), duo = s.squad('Ann', 'Ben'), rest = ['Cat', 'Dan', 'Eve', 'Fay'].map((name) => s.pilot(name, { mode: 'team' })), all = [...duo, ...rest];
  for (const c of all) Object.assign(s.store.all.get(c.party.members[0].name), { team: rated(1200) });
  for (const name of SIX) s.store.all.get(name).team = rated(1200);
  for (const c of all) c.say('ranked');
  s.find(...all);
  const third = rest.find((c) => racer(c).team === racer(duo[0]).team), others = rest.filter((c) => c !== third);
  s.start(...all);
  s.pass(9000);
  duo[0].say('leave');
  for (const c of [...others, duo[1], third]) { s.home(c); s.pass(300); }
  phase(s, third, 'results');
  const { verdict } = third.match.ranked, points = (c) => verdict[c.id].delta;
  assert.deepEqual(all.map(points), all.map((c) => sums(third, [duo[0].id]).get(c.id)));
  assert.deepEqual([third, duo[1], duo[0]].map(points), [-16, -31, -43], 'a stranger, a friend, and whoever left');
});

test('an account that is deleted in the middle of a race does not stop the others', () => {
  const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name));
  s.find(ann, ben);
  s.start(ann, ben);
  s.pass(9000);
  s.store.all.delete('Ann');
  s.home(ann);
  s.home(ben);
  phase(s, ben, 'results');
  assert.deepEqual(Object.keys(ben.match.ranked.verdict), [String(ben.id)]);
  ann.say('leave');
  s.ready(ann);
  assert.deepEqual([errors(ann), s.hub.ranked.seats.size, s.log], [['account-required'], 1, []]);
});

// ---- one account, two tabs ----

test('the tab that opened Ranked last has the seat, and the other one is told', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben'), { id } = ann, tab = s.pilot('Ann', { mode: null });
  assert.deepEqual([tab.id, names(tab), tab.party.leader, ann.last('gone').reason, s.hub.ranked.seats.size], [id, ['Ann', 'Ben'], id, 'replaced', 2]);
  assert.notEqual(ann.id, id, 'the first one goes on as somebody new');
  for (const [type, fields] of [['leave', {}], ['ready', { on: true }], ['door', { on: false }]]) ann.say(type, fields);
  ann.cut();
  assert.deepEqual(ben.party.members.map((m) => [m.name, m.online, m.ready]), [['Ann', true, false], ['Ben', true, false]]);
  assert.equal(ben.party.open, true);
});

test('a second tab takes the search over, and nobody searches twice', () => {
  const s = service(), ann = s.pilot('Ann');
  s.ready(ann);
  s.pass(5000);
  const tab = s.pilot('Ann');
  assert.equal(tab.party.queue.since, s.now - 5000);
  s.ready(ann);
  about(s.until('a match', () => tab.match), 7000);
  assert.deepEqual([ann.match, tab.match.ranked.racers.filter((r) => !r.ai).length, s.hub.rooms.size], [null, 1, 1]);
});

test('a second tab takes a race over while the first one is still loading it', () => {
  const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name)), { id } = ann;
  s.find(ann, ben);
  phase(s, ann, 'load');
  const { round } = ann.match, tab = s.pilot('Ann');
  assert.deepEqual([tab.id, tab.match.phase, ann.match], [id, 'load', null]);
  ann.say('loaded', { round });
  ben.say('loaded', { round });
  s.pass(2000);
  assert.equal(tab.match.phase, 'load', 'what the first tab says counts for nothing');
  tab.say('loaded', { round });
  phase(s, tab, 'race');
  s.pass(9000);
  ann.say('finish', { t: 6 });
  ann.say('leave');
  assert.equal(ben.heard('finish').filter((m) => m.id === id).length, 0);
  s.home(tab);
  s.home(ben);
  phase(s, tab, 'results');
  assert.deepEqual(s.store.filed.map((m) => m.racers.filter((r) => r.player === 'Ann').map((r) => [r.place, r.left])), [[[1, false]]]);
});

test('signing out in a race and in again does not make a second seat', () => {
  const s = service(), [ann, ben] = ['Ann', 'Ben'].map((name) => s.pilot(name)), { id } = ann;
  s.find(ann, ben);
  s.start(ann, ben);
  ann.session = false;
  ann.say('ranked');
  assert.deepEqual([errors(ann), ann.match.phase], [['account-required'], 'race'], 'the race is flown to its end');
  const tab = s.pilot('Ann');
  assert.deepEqual([tab.id, tab.match.code, ann.match, s.hub.ranked.seats.size], [id, ben.match.code, null, 2]);
  s.ready(tab);
  assert.equal(tab.party.queue, null, 'nobody searches from the middle of a race');
});

// ---- Ranked and the custom lobby ----

test('nobody is in Ranked and in a custom lobby at once', () => {
  const s = service(), [ann, ben] = s.squad('Ann', 'Ben'), guest = s.player(null), here = () => guest.match.players.some((p) => p.name === 'Ann');
  guest.say('create');
  s.ready(ann, ben);
  ann.say('join', { code: 'ZZZZ' });
  assert.deepEqual([errors(ann), ann.party.queue !== null], [['no-room'], true], 'a wrong code costs nobody their place');
  ann.say('join', { code: guest.match.code });
  assert.deepEqual([here(), names(ben), ben.party.queue, s.hub.ranked.seats.size], [true, ['Ben'], null, 1]);
  ann.say('ranked', { mode: 'solo' });
  assert.deepEqual([here(), ann.last('gone').reason, ann.match, names(ann)], [false, 'left', null, ['Ann']]);
  ann.say('create');
  assert.equal(ann.match.open, false);
  const tab = s.pilot('Ann');
  assert.deepEqual([ann.match.phase, names(tab), tab.match], ['lobby', ['Ann'], null], 'a second tab may be somewhere else, as a guest may');
  ann.say('ranked', { mode: 'solo' });
  assert.deepEqual([ann.last('gone').reason, ann.match, names(ann), tab.last('gone').reason], ['left', null, ['Ann'], 'replaced'], 'and when it takes the seat it hears that it has left its lobby');
  assert.equal(s.hub.rooms.size, 1);
});

test('custom races are what they were, for guests and for people with an account', () => {
  const s = service(), guest = s.player(null), ann = s.player('Ann');
  guest.say('create');
  ann.say('join', { code: guest.match.code });
  guest.say('vote', { map: 7 });
  guest.say('start');
  s.start(guest, ann);
  assert.deepEqual([guest.match.map, guest.match.ranked, guest.match.players.filter((p) => p.bot).length], [7, undefined, 4]);
  s.pass(9000);
  s.home(ann);
  s.home(guest);
  phase(s, guest, 'results');
  assert.deepEqual([guest.match.results[0].gained >= 10, s.store.filed.length, ann.party], [true, 0, undefined]);
  phase(s, guest, 'lobby');
});

// ---- the server at its limits ----

test('while there is no room for another match the search goes on', () => {
  const s = service({ limits: { rooms: 1 } }), guest = s.player(null), [ann, ben] = s.squad('Ann', 'Ben');
  guest.say('create');
  s.ready(ann, ben);
  s.pass(60000);
  assert.deepEqual([ann.match, ann.party.queue.found, ann.me.ready, s.log], [null, 2, true, []]);
  guest.say('leave');
  about(s.until('a match', () => ann.match && ben.match), 0);
});

test('whoever has waited a quarter of an hour for a free room is not taken for asleep when the match begins', () => {
  const s = service({ limits: { rooms: 1 } }), guest = s.player(null), ann = s.pilot('Ann');
  guest.say('create');
  s.ready(ann);
  for (let i = 0; i < 29; i++) { s.pass(30000); guest.say('chat', { text: 'still here' }); }
  guest.say('leave');
  s.until('a match', () => ann.match);
  s.pass(40000);
  assert.deepEqual([ann.match?.phase, ann.me.rest], ['race', null]);
});

test('a hundred and fifty people who wait for a free room do not hold up the races', () => {
  const s = service({ limits: { ...OPEN, rooms: 1 } }), guest = s.player(null), random = rng(4);
  guest.say('create');
  const all = Array.from({ length: 150 }, (_, i) => s.pilot(`P${i}`, { mode: 'team', team: rated(600 + Math.floor(random() * 1200)) }));
  s.ready(...all);
  s.skip(10000);   // now everybody looks everywhere
  const start = performance.now();
  s.pass(2500);
  // It is a tenth of that. Trying every way to make sides with every one of them took six seconds.
  assert.ok(performance.now() - start < 3000, `10 looks at the queue took ${Math.round(performance.now() - start)} ms`);
  assert.ok(all.every((c) => c.party.queue.found === FIELD));
});

test('a map that never loads counts for nobody, and the party is still there', () => {
  const s = service({ maps: { ...levels, get: () => undefined } }), [ann, ben] = s.squad('Ann', 'Ben');
  s.find(ann, ben);
  s.until('the end', () => !ann.match, 90000);
  assert.deepEqual([ann.last('gone').reason, s.store.filed, ann.me.rest, ann.me.racing, names(ben), s.hub.rooms.size, s.log], ['void', [], null, false, ['Ann', 'Ben'], 0, []]);
  s.find(ann, ben);
});

test('codes are not guessed quickly, and the right one works again after a while', () => {
  const s = service(), ann = s.pilot('Ann', { address: '2.2.2.2' }), ben = s.pilot('Ben'), { code } = ann.party;
  for (let i = 0; i < 40; i++) ben.say('ranked', { code: 'ZZZZ' });
  assert.deepEqual([errors(ben).filter((e) => e === 'no-party').length, errors(ben).at(-1)], [12, 'busy']);
  ben.say('ranked', { code });
  assert.deepEqual([errors(ben).at(-1), names(ann)], ['busy', ['Ann']], 'for as long as that the right one is no better');
  s.pass(10000);
  ben.say('ranked', { code });
  assert.deepEqual(names(ann), ['Ann', 'Ben']);
});

test('a party and a custom room never have the same code', () => {
  const s = service({ limits: OPEN }), taken = new Set(Array.from({ length: 20 }, (_, i) => s.pilot(`P${i}`).party.code)), guest = s.player(null), seen = new Set();
  for (let i = 0; i < 3000; i++) { guest.say('create'); seen.add(guest.match.code); }
  assert.deepEqual([taken.size, seen.size > 1500, [...seen].filter((code) => taken.has(code))], [20, true, []]);
});

// ---- whatever people do ----

// What has to be true at any moment. `pages` are those that are connected.
function sound({ hub, log }, pages) {
  const { parties, seats } = hub.ranked, accounts = new Set();
  let seated = 0;
  for (const party of parties.values()) {
    const { members, mode, since } = party, wants = ({ ready, person }) => ready && !person.room, here = ({ person }) => Boolean(person.client);
    assert.ok(members.length && members.length <= (mode === 'solo' ? 1 : 3), `a ${mode} party of ${members.length}`);
    assert.ok(since === null || members.every((m) => wants(m) && (here(m) || hub.now() - m.person.lostAt <= 8300)), 'a search that not everybody wants');
    assert.ok(since !== null || !members.every((m) => wants(m) && here(m)), 'everybody is ready, and nothing happens');
    for (const { person } of members) {
      seated++;
      assert.ok(person.party === party && seats.get(person.account.id) === person && hub.people.get(person.token) === person, 'one account in two places');
      assert.ok(!person.room || person.room.ranked, 'somebody in Ranked and in a custom lobby');
    }
  }
  assert.equal(seated, seats.size, 'a seat is left over');
  for (const room of hub.rooms.values()) {
    assert.ok(room.people.length, 'a room without people');
    for (const { id } of room.people) {
      const person = hub.byId.get(id);
      assert.equal(person?.room, room, 'a player who is somewhere else');
      if (!room.ranked) continue;
      const { account } = room.seat(id);
      assert.ok(!accounts.has(account) && [undefined, person].includes(seats.get(account)), 'one account in two races, or in a race and searching');
      accounts.add(account);
    }
  }
  for (const c of pages) {
    const { room, party } = c.client.person;
    assert.equal(c.match?.code, room?.code, 'a page that shows another place than the one its player is in');
    if (party) assert.deepEqual([c.party.code, c.party.queue?.since ?? null, c.party.members.map((m) => [m.id, m.ready, m.online, m.racing])], [party.code, party.since, party.members.map((m) => [m.id, m.ready, Boolean(m.person.client), Boolean(m.person.room)])]);
  }
  assert.deepEqual(log, []);
}


test('whatever people do and however often their lines break, nobody is in two places, stuck or left over', () => {
  let matches = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const random = rng(seed * 31), any = (list) => list[Math.floor(random() * list.length)], often = (share) => random() < share;
    const s = service({ seed, phases: FAST, queue: { fill: any([1, 4]) }, limits: { ...OPEN, rooms: any([2, 40]) } }), all = [];
    const here = () => all.filter((c) => s.hub.clients.has(c.client)), codes = () => [...s.hub.ranked.parties.keys(), ...s.hub.rooms.keys(), 'ZZZZ'];
    const dial = (account, token) => { const c = s.player(account, { token }); all.push(c); return c; };
    const everybody = (act) => () => { for (const c of here()) if (often(0.8)) act(c); };
    const usual = [
      () => { if (here().length < 12) dial(often(0.1) ? null : any(SIX)).say('ranked', { mode: any(['solo', 'team', null]), code: often(0.4) ? any(codes()) : '' }); },
      (c) => c.say('ranked', { mode: any(['solo', 'team', null]), code: often(0.4) ? any(codes()) : '' }),
      ...Array(4).fill(everybody((c) => c.say('ready', { on: true }))), (c) => c.say('ready', { on: false }), (c) => c.say('mode', { mode: any(['solo', 'team']) }), (c) => c.say('leave'), (c) => c.say('chat', { text: 'hi' }),
      ...Array(4).fill(everybody((c) => { if (c.match) c.say('loaded', { round: c.match.round }); })), ...Array(8).fill(() => s.pass(any([50, 250, 1000, 3000]))),
      (c) => { if (c.match?.startAt) s.at(c, random() * level.track.length); }, (c) => { if (c.match?.startAt) s.home(c); },
      ...Array(2).fill((c) => c.cut(often(0.2))), ...Array(3).fill(() => { const c = any(all); if (c && !here().includes(c)) dial(c.account, c.last('welcome').token).say('ranked'); }),
    ];
    const rare = [
      (c) => c.say('door', { on: often(0.7) }), (c) => c.say('kick', { id: any([...s.hub.byId.keys()]) }), (c) => c.say('quick'), (c) => c.say('create'), (c) => c.say('join', { code: any(codes()) }), (c) => c.say('start'),
      (c) => { for (const o of all) if (o.account === c.account) o.session = false; }, (c) => s.store.all.delete(c.account), () => s.pass(any([20000, 61000])),
    ];
    // Every third of them is about rare things, the others are about races.
    for (let i = 0; i < 300; i++) { any(often(seed % 3 ? 0.03 : 0.4) ? rare : usual)(any(here()) ?? dial(any(SIX))); sound(s, here()); }
    matches += s.hub.ranked.matches;
    for (const c of here()) c.cut(often(0.5));
    s.pass(200000);
    empty(s);
    assert.deepEqual(s.log, []);
  }
  assert.ok(matches > 12, `${matches} matches`);
});

test('no input from somebody with an account can crash the server or disturb a party, a search or a race', () => {
  const s = service({ limits: OPEN }), [ann, ben, bad] = s.squad('Ann', 'Ben', 'Bad'), cat = s.pilot('Cat'), random = rng(11), any = (list) => list[Math.floor(random() * list.length)], good = [ann, ben, cat];
  const types = ['hello', 'ping', 'quick', 'create', 'join', 'leave', 'profile', 'vote', 'ready', 'option', 'allow', 'start', 'loaded', 'gate', 'finish', 'grab', 'use', 'blocked', 'emote', 'chat', 'ranked', 'mode', 'door', 'kick', '__proto__', 'constructor', '', 7, null];
  const fields = ['v', 't', 'token', 'name', 'color', 'look', 'code', 'map', 'on', 'what', 'round', 'index', 'kind', 'from', 'text', 'mode', 'id', 'account', 'player', 'party'];
  const values = () => [null, undefined, -1, 0, 1, 2, 2.5, 239, 240, 1e308, NaN, 'x', 'solo', 'team', ann.party.code, ann.last('welcome').id, ben.id, 'ZZZZ', 'Ann', '__proto__', '\u0000\uD800', [], [[]], ['solo'], {}, { toString: 1 }, true, false, 'a'.repeat(900)];
  const storm = () => {
    for (const raw of ['', '{', 'null', '[]', '7', '"x"', '{"type":{}}', '{"type":"ranked","mode":{"a":1},"code":["KITE"]}', '{"type":"kick","id":"1"}', '{"type":"door"}']) bad.raw(raw);
    for (let i = 0; i < 600; i++) bad.raw(JSON.stringify({ type: any(types), ...Object.fromEntries(Array.from({ length: 3 }, () => [any(fields), any(values())])) }));
    for (let i = 0; i < 200; i++) { const noise = new Uint8Array(packMotion(MOTION.up, []).byteLength + 44).map(() => random() * 256); noise.set([MOTION.up, 1]); bad.raw(noise, true); }
  };
  s.ready(cat);
  for (let i = 0; i < 12; i++) {
    storm();
    bad.say('ranked', { code: ann.party.code });
    s.ready(...good, bad);
    s.pass(any([500, 3000, 13000]));
    for (const c of good) if (c.match) c.say('loaded', { round: c.match.round });
    sound(s, [...good, bad]);
  }
  assert.ok(good.every((c) => c.closed === null && c.party && !c.heard('error').some((e) => e.code !== 'cooldown')), JSON.stringify(good.map(errors)));
  assert.ok(s.hub.ranked.matches > 0);
  ann.say('ping', { t: 42 });
  assert.equal(ann.last('pong').t, 42);
});
