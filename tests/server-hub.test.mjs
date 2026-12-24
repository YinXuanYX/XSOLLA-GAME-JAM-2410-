import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rng } from '../src/core/noise.js';
import { CHAT, CODE_LENGTH, MOTION, RANDOM_MAP, SEATS, VERSION, cleanCode, packMotion } from '../src/net/protocol.js';
import { addressOf, originAllowed } from '../server/attach.js';
import { Hub } from '../server/Hub.js';
import { levels } from './server-kit.mjs';

function service({ limits, maps = levels } = {}) {
  let clock = 5e6;
  const log = [];
  const hub = new Hub({ levels: maps, now: () => clock, random: rng(3), log: (line) => log.push(line), limits });
  const s = {
    hub, log,
    pass(ms) { for (const end = clock + ms; clock < end;) { clock += 50; hub.tick(); } },
    connect(address = '1.1.1.1') {
      const got = [];
      const c = { got, closed: null, socket: { bufferedAmount: 0, send: (data) => got.push(typeof data === 'string' ? JSON.parse(data) : data), close: (code) => { c.closed = code; }, kill: () => { c.closed = 'killed'; } } };
      c.client = hub.open(c.socket, address);
      c.raw = (data, binary = false) => hub.receive(c.client, data, binary);
      c.say = (type, fields = {}) => c.raw(JSON.stringify({ type, ...fields }));
      c.last = (type) => got.filter((m) => m.type === type).at(-1);
      c.cut = () => hub.close(c.client);
      return c;
    },
    player(name = 'Ann', { token, address } = {}) {
      const c = s.connect(address);
      c.say('hello', { v: VERSION, name, color: 0, token });
      return c;
    },
    get rooms() { return hub.rooms.size; },
  };
  return s;
}
const codeOf = (c) => c.last('room').code;

test('quick race fills the fullest open room that can still be joined', () => {
  const s = service(), [a, b, c, d] = ['A', 'B', 'C', 'D'].map((n) => s.player(n));
  a.say('quick');
  s.pass(26000);                       // a's room is loading by now
  assert.equal(a.last('room').phase, 'load');
  b.say('create');
  c.say('quick');
  assert.equal(s.rooms, 3, 'neither the busy room nor the private one');
  d.say('quick');
  assert.equal(codeOf(d), codeOf(c));
  const e = s.player('E');
  e.say('create');
  e.say('quick');
  assert.equal(codeOf(e), codeOf(c), 'moving on leaves the old room, which closes');
  assert.equal(s.rooms, 3);
  assert.equal(c.last('room').players.filter((p) => !p.bot).length, 3);
});

test('quick race prefers the room with more people', () => {
  const s = service(), players = Array.from({ length: SEATS + 2 }, (_, i) => s.player(`P${i}`));
  for (const p of players) p.say('quick');
  assert.equal(s.rooms, 2);
  const [big, small] = [codeOf(players[0]), codeOf(players.at(-1))];
  assert.notEqual(big, small);
  players[3].say('leave');
  players[3].say('quick');
  assert.equal(codeOf(players[3]), big);
});

test('a code opens a private room to friends, however they type it', () => {
  const s = service(), a = s.player('A'), b = s.player('B');
  a.say('create');
  const { code, open } = a.last('room');
  assert.equal(open, false);
  assert.equal(code, cleanCode(code));
  assert.equal(code.length, CODE_LENGTH);
  b.say('join', { code: ` ${code.toLowerCase()} ` });
  assert.equal(codeOf(b), code);
  const talk = b.got.length;
  b.say('join', { code });
  assert.equal(b.got.length, talk, 'already there');
});

test('a wrong code and a full room are said out loud, and you stay where you are', () => {
  const s = service(), host = s.player('H'), late = s.player('L');
  late.say('join', { code: 'ZZZZ' });
  assert.equal(late.last('error').code, 'no-room');
  host.say('create');
  for (let i = 1; i < SEATS; i++) s.player(`P${i}`).say('join', { code: codeOf(host) });
  late.say('create');
  const mine = codeOf(late);
  late.say('join', { code: codeOf(host) });
  assert.equal(late.last('error').code, 'full');
  assert.ok(late.last('error').text.length > 5);
  assert.equal(codeOf(late), mine);
  assert.equal(host.last('room').players.length, SEATS);
});

test('codes can be said out loud and never come up rude', () => {
  const s = service({ limits: { rooms: 400, roomsEach: 400 } }), seen = new Set();
  for (let i = 0; i < 200; i++) { const c = s.player('A', { address: `9.9.${i}.1` }); c.say('create'); seen.add(codeOf(c)); }
  assert.equal(seen.size, 200);
  for (const code of seen) {
    assert.match(code, /^([BDFGHJKLMNPRSTVWZ][AEU]){2}$|^([AEU][BDFGHJKLMNPRSTVWZ]){2}$/);
    assert.doesNotMatch(code, /ANAL|ANUS|RAPE|NUDE|FAG|FUK/);
  }
});

test('a dropped player keeps the seat for 20 s and comes back with their token', () => {
  const s = service(), a = s.player('A'), b = s.player('B');
  a.say('quick');
  b.say('quick');
  const { id, token } = b.last('welcome');
  b.cut();
  assert.equal(a.last('room').players.find((p) => p.id === id).online, false);
  s.pass(15000);
  const again = s.player('B', { token });
  assert.deepEqual([again.last('welcome').id, again.last('welcome').room], [id, codeOf(a)]);
  assert.equal(again.last('room').players.find((p) => p.id === id).online, true);
  again.cut();
  s.pass(20100);
  assert.equal(a.last('room').players.some((p) => p.id === id), false);
  const stranger = s.player('B', { token });
  assert.equal(stranger.last('welcome').room, undefined);
  assert.notEqual(stranger.last('welcome').token, token);
});

test('a second tab with the same token takes the seat, and the first one goes on as somebody new', () => {
  const s = service(), a = s.player('A');
  a.say('create');
  const code = codeOf(a), mine = a.last('welcome'), tab = s.player('A', { token: mine.token });
  assert.deepEqual([tab.last('welcome').id, tab.last('welcome').room], [mine.id, code]);
  assert.equal(a.last('gone').reason, 'replaced');
  assert.equal(a.closed, null, 'hanging up would make it dial again and take the seat back');
  assert.notEqual(a.last('welcome').token, mine.token);
  a.say('create');
  assert.notEqual(codeOf(a), code);
  a.cut();
  assert.equal(tab.last('room').players[0].online, true);
});

test('closing the game on purpose frees the seat at once', () => {
  const s = service(), a = s.player('A'), b = s.player('B');
  a.say('create');
  b.say('join', { code: codeOf(a) });
  s.hub.close(b.client, true);
  assert.equal(a.last('room').players.filter((p) => !p.bot).length, 1);
  s.hub.close(a.client, true);
  assert.equal(s.rooms, 0);
});

test('a room closes when the last person is gone, whatever way they went', () => {
  const s = service(), a = s.player('A'), b = s.player('B');
  a.say('create');
  b.say('quick');
  assert.equal(s.rooms, 2);
  a.say('leave');
  assert.equal(a.last('gone').reason, 'left');
  assert.equal(s.rooms, 1);
  b.cut();
  s.pass(19000);
  assert.equal(s.rooms, 1);
  s.pass(1100);
  assert.equal(s.rooms, 0);
  assert.deepEqual(s.hub.stats, { rooms: 0, players: 1 });
});

test('a host who leaves the page to send the invite keeps the private lobby for three minutes', () => {
  const s = service(), a = s.player('A');
  a.say('create');
  const { token } = a.last('welcome'), code = codeOf(a);
  a.cut();
  s.pass(170000);
  assert.equal(s.player('A', { token }).last('welcome').room, code);
  assert.equal(s.rooms, 1);
});

test('someone who fell asleep is let go, someone who plays is not', () => {
  const s = service({ limits: { idle: 60000 } }), a = s.player('A'), b = s.player('B');
  a.say('create');
  b.say('create');
  for (let i = 0; i < 8; i++) { s.pass(10000); a.say('ping', { t: 1 }); a.say('loaded', { round: 0 }); b.say('vote', { map: i % 2 ? 6 : 7 }); }
  assert.equal(a.last('gone').reason, 'closed');
  assert.equal(b.last('gone'), undefined);
  assert.equal(s.rooms, 1);
});

test('an old game and a full server are turned away with a reason', () => {
  const s = service({ limits: { rooms: 1 } }), old = s.connect();
  old.say('hello', { v: VERSION + 1, name: 'A', color: 0 });
  assert.equal(old.last('error').code, 'version');
  assert.equal(old.last('welcome'), undefined);
  assert.notEqual(old.closed, null);
  s.player('A').say('create');
  const b = s.player('B');
  b.say('create');
  assert.equal(b.last('error').code, 'busy');
  assert.equal(s.rooms, 1);
});

test('leaving and coming back does not buy more chat lines', () => {
  const s = service(), a = s.player('A'), b = s.player('B');
  a.say('create');
  for (let i = 0; i < 6; i++) {
    b.say('join', { code: codeOf(a) });
    for (let n = 0; n < 4; n++) b.say('chat', { text: `${i} ${n}` });
    b.say('leave');
  }
  assert.equal(a.got.filter((m) => m.type === 'chat').flatMap((m) => m.lines).length, CHAT.burst);
});

test('one address cannot walk in and out all day', () => {
  const s = service({ limits: { enter: { rate: 0.5, burst: 4 } } }), a = s.player('A', { address: '9.9.9.9' }), b = s.player('B');
  a.say('create');
  const joined = () => a.got.filter((m, i, all) => m.type === 'room' && m.players.some((p) => p.name === 'B') && !all.slice(0, i).findLast((o) => o.type === 'room').players.some((p) => p.name === 'B')).length;
  for (let i = 0; i < 20; i++) { b.say('join', { code: codeOf(a) }); b.say('leave'); }
  assert.equal(joined(), 4);
  assert.equal(b.last('error').code, 'often');
  s.pass(3000);
  b.say('join', { code: codeOf(a) });
  assert.equal(joined(), 5, 'a moment later the door is open again');
});

test('one address cannot take every socket', () => {
  const s = service({ limits: { sockets: 3 } });
  for (let i = 0; i < 3; i++) { assert.ok(s.hub.admits('5.5.5.5')); s.connect('5.5.5.5'); }
  assert.equal(s.hub.admits('5.5.5.5'), false);
  assert.equal(s.hub.admits('6.6.6.6'), true);
});

test('names are cleaned and an empty one gets a stand-in', () => {
  const s = service(), a = s.player('  <b>Zoë</b>\n'), b = s.player('<>');
  a.say('create');
  assert.equal(a.last('room').players[0].name, 'bZoëb');
  b.say('create');
  assert.match(b.last('room').players[0].name, /\w/);
});

test('no input can crash the server or disturb a room', () => {
  const s = service({ limits: { talk: { rate: 1e9, burst: 1e9 }, motion: { rate: 1e9, burst: 1e9 }, abuse: Infinity } });
  const good = s.player('Good'), bad = s.player('Bad'), random = rng(11);
  good.say('create');
  bad.say('join', { code: codeOf(good) });
  const types = ['hello', 'ping', 'quick', 'join', 'profile', 'vote', 'ready', 'option', 'allow', 'start', 'loaded', 'gate', 'finish', 'grab', 'use', 'blocked', 'emote', 'chat', '__proto__', 'constructor', 'toString', '', 7, null];
  const values = [null, undefined, -1, 0, 1, 2.5, 1e308, NaN, 'x', '__proto__', '\u0000\uD800', [], [[]], {}, { toString: 1 }, true, 'a'.repeat(900)];
  const fields = ['v', 't', 'token', 'name', 'color', 'code', 'map', 'on', 'bots', 'what', 'round', 'index', 'kind', 'from', 'text'];
  const any = (list) => list[Math.floor(random() * list.length)];
  const storm = () => {
    for (const raw of ['', '{', 'null', '[]', '7', '"x"', '{"type":{}}', '[[[[[[']) bad.raw(raw);
    for (let i = 0; i < 1500; i++) bad.raw(JSON.stringify({ type: any(types), ...Object.fromEntries(Array.from({ length: 3 }, () => [any(fields), any(values)])) }));
    for (let i = 0; i < 300; i++) bad.raw(Uint8Array.from({ length: Math.floor(random() * 60) }, () => random() * 256), true);
    const noise = new Uint8Array(packMotion(MOTION.up, []).byteLength + 44).map(() => random() * 256);
    noise[0] = MOTION.up;
    noise[1] = 1;
    for (let i = 0; i < 300; i++) { noise[2 + Math.floor(random() * 44)] = random() * 256; bad.raw(noise, true); }
  };
  const code = codeOf(good);
  for (let i = 0; i < 10; i++) {
    storm();
    if (good.last('room').phase === 'lobby') good.say('start');
    s.pass(4000);
  }
  assert.deepEqual(s.log, []);
  assert.equal(good.last('gone'), undefined);
  assert.equal(codeOf(good), code);
  good.say('ping', { t: 42 });
  assert.equal(good.last('pong').t, 42);
});

test('a message with a wrong field is ignored whole', () => {
  const s = service(), a = s.player('A');
  a.say('create');
  const before = a.got.length;
  a.say('ready', { on: 'yes' });
  a.say('emote', { index: 99 });
  a.say('emote', { index: '1' });
  a.say('option', { bots: 'godlike' });
  a.say('allow', { what: 'items', on: 'no' });
  a.say('allow', { what: 'constructor', on: false });
  a.say('chat', { text: ' \u200B ' });
  a.say('chat', { text: { toString: 'x' } });
  a.say('profile', { name: {}, color: 0 });
  a.say('vote', { map: 'bogus' });
  assert.equal(a.got.length, before);
  a.say('vote', { map: RANDOM_MAP });
  assert.equal(a.last('room').players[0].vote, RANDOM_MAP);
  a.say('ready', { on: true });
  assert.equal(a.last('room').players[0].ready, true);
});

test('a flood is cut short, then cut off', () => {
  const s = service(), a = s.player('A');
  for (let i = 0; i < 200; i++) a.say('ping', { t: i });
  const answers = a.got.filter((m) => m.type === 'pong').length;
  assert.ok(answers > 20 && answers < 60, `${answers} answers`);
  s.pass(2000);
  a.say('ping', { t: 999 });
  assert.equal(a.last('pong').t, 999, 'a short burst is forgiven');
  for (let i = 0; i < 1000; i++) a.say('ping', { t: i });
  assert.notEqual(a.closed, null);
});

test('a slow connection misses motion, not messages', () => {
  const s = service(), a = s.player('A');
  a.say('create');
  a.say('start');
  while (a.last('room').phase !== 'race') { a.say('loaded', { round: 1 }); s.pass(500); }
  const motion = () => a.got.filter((m) => m instanceof ArrayBuffer).length, before = motion();
  a.socket.bufferedAmount = 200000;
  s.pass(1000);
  assert.equal(motion(), before);
  a.say('emote', { index: 1 });
  assert.equal(a.last('emote').index, 1);
  a.socket.bufferedAmount = 0;
  s.pass(1000);
  assert.ok(motion() >= before + 20);
});

test('a room that breaks is closed and logged in one line, and the others go on', () => {
  let bad = false;
  const maps = { ...levels, get: () => { if (bad) throw new Error('broken\nmap'); return levels.get(); } };
  const s = service({ maps }), a = s.player('A'), b = s.player('B');
  a.say('create');
  a.say('start');
  s.pass(3700);
  assert.equal(a.last('room').phase, 'load');
  b.say('create');
  bad = true;
  s.pass(100);
  assert.equal(a.last('gone').reason, 'closed');
  assert.equal(b.last('gone'), undefined);
  assert.equal(s.rooms, 1);
  assert.equal(s.log.length, 1);
  assert.doesNotMatch(s.log[0], /\n/);
});

test('only a proxy on this machine is believed about who is calling', () => {
  const req = (remoteAddress, forwarded) => ({ socket: { remoteAddress }, headers: forwarded ? { 'x-forwarded-for': forwarded } : {} });
  assert.equal(addressOf(req('::ffff:127.0.0.1', '6.6.6.6, 7.7.7.7')), '7.7.7.7');
  assert.equal(addressOf(req('8.8.8.8', '7.7.7.7')), '8.8.8.8');
  assert.equal(addressOf(req('127.0.0.1')), '127.0.0.1');
  assert.equal(addressOf(req('127.0.0.1', '2001:db8:1:2:aaaa::1')), addressOf(req('2001:db8:1:2:bbbb:1:2:3')));
  assert.notEqual(addressOf(req('2001:db8:1:2::1')), addressOf(req('2001:db8:1:3::1')));
});

test('other sites cannot open a socket in a visitor\'s browser', () => {
  const req = (origin, host = 'play.example.com') => ({ headers: { origin, host } });
  assert.equal(originAllowed(req('https://play.example.com'), ''), true);
  assert.equal(originAllowed(req('https://evil.example.net'), ''), false);
  assert.equal(originAllowed(req('null'), ''), false);
  assert.equal(originAllowed(req('http://localhost:3000', '127.0.0.1:8787'), ''), true);
  assert.equal(originAllowed(req(undefined), ''), true);
  assert.equal(originAllowed(req('https://a.example'), 'https://a.example, https://b.example'), true);
  assert.equal(originAllowed(req('https://play.example.com'), 'https://a.example'), false);
});
