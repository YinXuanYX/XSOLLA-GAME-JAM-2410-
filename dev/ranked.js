// Every screen of Ranked with made-up pilots. No server and no game.
// ranked.html?screen=gate|solo|team|found|load|race|verdict|title
//   &bg=dawn|storm|night|bright  &input=touch  &long (long names)  &at=seconds into the phase  &hold (freeze the clock)
//   &banners=1 (everybody has another banner, from this one on)
//   gate:     &as=out|asking|lost|none|google  &code=KITE
//   solo, team: &elo=1168 &held &fresh (nothing flown yet) &placed=1 &queue=7 (seconds searched) &with=0|1|2 (friends) &guest (somebody else leads)
//               &closed &rest (left a race just now) &error &silent (the server has not answered) &chat=0..4
//   found, load, race, verdict: &mode=solo|team  &map=5
//   verdict:  &elo=1168&delta=26  &place=1..6  &lost  &held  &placing=1..3 (that placement race)  &unsaved  &xp=1240  &pay=170
//   &sheet=ladder|races|guide opens that one. &rows, &mine, &mute and &wait are about what the server says there, see accounts.js.
// window.preview has the ui, a log of everything it reported, and `party`, `match` to change and `send()` again.
import { UI } from '../src/ui/UI.js';
import { PHASES, VERDICT_MS } from '../src/net/protocol.js';
import { BANNERS } from '../src/net/banners.js';
import { CRESTS, SCARVES, SKINS } from '../src/net/looks.js';
import { PLACEMENTS, POOL, START, TEAMS, TEAM_POINTS, advance, fresh, rankAt, teamScore, teamWinner } from '../src/net/ranked.js';
import { COURSES, COURSE_LIST } from '../src/world/courses.js';
import { makeOwners, payOf } from './accounts.js';
import { visit } from './friends.js';

const params = new URLSearchParams(location.search), has = (name) => params.has(name), number = (name, or) => Number(params.get(name) ?? or);
const screen = params.get('screen') ?? 'solo', mode = params.get('mode') ?? (screen === 'team' ? 'team' : 'solo'), ME = 2;

const SKIES = { bright: ['#3f8fdc', '#a9d3f0', '#fff6df', '#ffe2ae'], dawn: ['#2f8f9d', '#7cc4bd', '#ffe0a3', '#ffc27a'], storm: ['#171233', '#372a63', '#6b4d91', '#3a2c5c'], night: ['#081634', '#123a70', '#3f7fb5', '#1c4a7c'] };
function paint(name) {
  const canvas = document.getElementById('sky'), w = (canvas.width = innerWidth), h = (canvas.height = innerHeight), g = canvas.getContext('2d'), wash = g.createLinearGradient(0, 0, 0, h);
  (SKIES[name] ?? SKIES.bright).forEach((c, i) => wash.addColorStop(i / 3, c));
  g.fillStyle = wash;
  g.fillRect(0, 0, w, h);
  let seed = 9;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 46; i++) { g.fillStyle = `rgb(255 255 255 / ${0.12 + rand() * 0.3})`; g.beginPath(); g.ellipse(rand() * w, h * (0.3 + rand() * 0.75), w * 0.08, h * 0.05, 0, 0, 7); g.fill(); }
}

const NAMES = has('long') ? ['WWWWWWWWWWWWWW', 'Maximilian Wmm', 'Kite Conductor', 'Mmmmmmmmmmmmmm', 'J\u00f6rg-\u00c5ke 1234', 'Wanderlust Wow'] : ['Mika', 'Swift Heron', 'Juno', 'Kestrel', 'Marlo', 'Tansy'];
const look = (i, duo = true) => ({ skin: SKINS[(i * 11 + 8) % SKINS.length].id, crest: CRESTS[(i * 2 + 1) % 7].id, scarf: SCARVES[i % 6].id, duo });
const rated = (elo, over = {}) => { const placed = has('fresh') ? 0 : number('placed', PLACEMENTS), rank = placed < PLACEMENTS ? null : rankAt(elo) + (has('held') ? 1 : 0); return { ...fresh(), elo, rank, held: has('held'), placed, peak: elo + 36, games: has('fresh') ? 0 : 14, wins: has('fresh') ? 0 : 3, podiums: has('fresh') ? 0 : 8, streak: has('fresh') ? 0 : 3, ...over }; };
const cloth = (i) => BANNERS[has('banners') ? (number('banners', 0) + i) % BANNERS.length : 0].id;
const elo = number('elo', 1168), began = performance.now();
let frozen = null, offset = 0;
const now = () => frozen ?? 1e9 + performance.now() - began + offset;
const who = { name: NAMES[1], color: 0, look: look(0) };

const log = [], profile = { name: NAMES[1], color: 0, look: look(0) };
const COURSE = (map) => COURSES[map];
const recent = has('fresh') ? [] : [[5, 1, 58.21, 24], [9, 3, 61.7, 5], [13, 5, 66.02, -14], [7, 2, 60.4, 14], [11, 6, null, -24]].map(([map, place, time, delta], i) => ({ course: COURSE(map), mode: 'solo', place, time, delta, left: i === 4 }));

const members = [1, 2, 3].filter((id) => id === ME || (screen === 'team' && id <= [0, 1, 3][number('with', 2)])).map((id) => ({
  id, name: NAMES[id - 1], color: [3, 0, 1][id - 1], look: look([4, 0, 6][id - 1]), banner: cloth(id - 1), xp: [5200, 1240, 260][id - 1], solo: rated(elo), team: rated([1432, elo, 942][id - 1], id === 3 ? { rank: null, placed: 1 } : {}),
  ready: has('queue') || id === 1, online: true, racing: false, rest: id === ME && has('rest') ? now() + 42000 : null,
}));
const party = {
  type: 'party', code: 'KITE', mode: screen === 'team' ? 'team' : 'solo', open: !has('closed'), leader: has('guest') ? 1 : ME, members, maps: POOL,
  queue: has('queue') ? { since: now() - number('queue', 7) * 1000, reach: number('queue', 7) < 5 ? 150 : number('queue', 7) < 9 ? 350 : null, found: 2, fillsAt: now() + (12 - number('queue', 7)) * 1000 } : null,
};

const place = number('place', 2), team = mode === 'team', map = number('map', 5);
const sides = [0, 0, 1, 1, 0, 1];
const field = NAMES.map((name, i) => ({ id: i < 3 ? i + 1 : 240 + i, name, color: team ? TEAMS[sides[i]].color : [3, 0, 1, 5, 2, 4][i], look: look(i * 2, false), team: team ? sides[i] : null, ai: i > 2, party: team && i < 2 ? 0 : null, banner: cloth(i), xp: i > 2 ? null : 1240 + i * 900, elo: elo + [60, 0, -40, 12, -66, 90][i], rank: rankAt(elo + [60, 0, -40, 12, -66, 90][i]) }));
const order = field.filter((r) => r.id !== ME);
order.splice(place - 1, 0, field[1]);
const times = [57.31, 57.9, 59.42, 61.03, 64.8, null];
const match = {
  type: 'room', code: '#7', open: false, host: null, phase: 'found', round: 7, endsAt: null, cup: { race: 0, of: 4, over: false }, bots: 'mixed', allows: { items: true, assist: true }, maps: POOL,
  players: field.map((r) => ({ id: r.id, name: r.name, color: r.color, look: r.look, bot: r.ai, ready: r.ai, vote: null, points: 0, wins: 0, online: true, racing: true, team: r.team })), map, tied: null, startAt: null, grid: [1, 243, 2, 3, 244, 245], results: [], awards: [],
  ranked: { mode, racers: field, score: null, winner: null, verdict: null },
};
function judge() {
  match.results = order.map((r, i) => ({ id: r.id, place: i + 1, time: times[i], gained: team && times[i] !== null ? TEAM_POINTS[i] : 0 }));
  const at = order.map((r, i) => ({ team: r.team, home: times[i] !== null })), delta = number('delta', has('lost') ? -18 : 26), placing = number('placing', 0);
  const before = placing ? { ...fresh(), placed: placing - 1, games: placing - 1, elo: START + (placing - 1) * 60 } : rated(elo);
  if (has('held')) Object.assign(before, { held: false, rank: rankAt(elo) });
  const after = advance(before, { delta, good: delta > 0 }), xp = number('xp', 1240);
  Object.assign(match.ranked, { score: team ? teamScore(at) : null, winner: team ? (has('lost') ? 1 - field[1].team : teamWinner(at)) : null, verdict: has('unsaved') ? {} : { [ME]: { delta, before, after, xp: { before: xp, after: xp + 130 }, left: false }, 1: { delta: -9, before, after, xp: { before: 0, after: 60 }, left: false }, 3: { delta: -31, before, after, xp: { before: 0, after: 0 }, left: true } } });
}

let error = has('error') ? 'No party has that code.' : null;
const REPLY = {
  mode: ({ mode: its }) => { party.mode = its; send(); }, door: ({ on }) => { party.open = on; send(); },
  ready: ({ on }) => { members.find((m) => m.id === ME).ready = on; party.queue = on && members.every((m) => m.ready) ? { since: now(), reach: 150, found: 1, fillsAt: now() + 12000 } : null; send(); },
  kick: ({ id }) => { members.splice(members.findIndex((m) => m.id === id), 1); send(); }, 'party-join': ({ code }) => { error = `No party has the code ${code}.`; send(); },
  emote: ({ index }) => ui.race.emote(ME, index), chat: ({ text }) => say(ME, text), close: () => ui.showMenu({ courses: COURSE_LIST, records: {} }), ranked: () => send(),
};
const ui = new UI({ onRace: (action, data) => { log.push([action, data]); REPLY[action]?.(data); }, onHover(id) { if (Number.isFinite(id)) log.push(['preview', id]); }, onSelect() {}, onLook() {}, onPress() {}, onResume: () => ui.showGame(COURSES[map]) });
ui.setInput(params.get('input') ?? 'mouse');
const asked = new URLSearchParams(params);
asked.set('as', 'in');   // `as` is about the gate here, and whoever is past it has an account
const owners = makeOwners(asked, COURSE_LIST), { crowd } = owners;
ui.join(owners);
Object.assign(REPLY, crowd.replies((id) => NAMES[id - 1]));

const send = () => ui.race.party(has('silent') ? null : structuredClone(party), { me: ME, now, who, recent, error, courses: COURSES, invite: 'https://soar.example/?party=KITE', link: 'online' });
const show = (phase, ms, elapsed = number('at', 0)) => {
  Object.assign(match, { phase, endsAt: now() + ms - elapsed * 1000 });
  ui.race.room(structuredClone(match), { me: ME, now, courses: COURSES, invite: '' });
};
let line = 0;
const say = (id, text) => { const m = members.find((p) => p.id === id); if (m) ui.race.say([{ n: ++line, id, name: m.name, color: m.color, text }]); };
const LINES = [[1, 'one more for the road?'], [3, 'only if you lead this time'], [ME, 'deal'], [1, 'stay close to me on the first bend, we both fill up there']];

const open = {
  title: () => { ui.showMenu({ courses: COURSE_LIST, records: {} }); ui.flying(COURSES[1]); },
  gate: () => { const as = params.get('as') ?? 'out'; ui.race.gate({ state: as === 'google' ? 'out' : as, why: as === 'google' ? 'google' : null, who, code: params.get('code') }); },
  solo: send, team: send,
  found: () => show('found', PHASES.found.ms),
  load: () => show('load', PHASES.load.ms, number('at', 2)),
  race: () => {
    const LENGTH = 3200, t = number('at', 24);
    match.startAt = now() - t * 1000;
    show('grid', 0, 0);
    ui.race.start({ course: COURSES[map], players: structuredClone(match.players), me: ME, length: LENGTH });
    show('race', 200000, 0);
    const s = order.map((r, i) => ({ id: r.id, s: 1500 - i * 46, gap: i * 0.8, out: false, finished: false, state: null }));
    const live = { place, standings: s, item: params.get('item') ?? 'bolt', ward: 0, gale: 0, jam: 0, draft: 0.7, incoming: null, lastCall: null, watching: null, finished: false, score: team ? teamScore(order) : null,
      tags: s.filter((r) => r.id !== ME).map((r, i) => ({ id: r.id, distance: 20 + i * 30, on: i < 3, x: innerWidth * (0.36 + i * 0.13), y: innerHeight * (0.42 + (i % 2) * 0.06) })) };
    const fly = () => { ui.update(1 / 60, { time: t, speed: 78, flow: 0.6, charges: 2, maxCharges: 3, gate: 5, totalGates: 15, distance: 0, threat: 0, best: null, left: true, right: false, target: { locked: true, side: 'right', sync: false, x: innerWidth * 0.62, y: innerHeight * 0.32, distance: 42 } }); ui.race.frame(1 / 60, live); requestAnimationFrame(fly); };
    fly();
    if (has('toast')) ui.toast('In formation', 'flow');
  },
  verdict: () => { judge(); ui.race.paid(payOf(params, 'ranked')); show('results', VERDICT_MS, number('at', 0)); },
};

paint(params.get('bg') ?? 'dawn');
addEventListener('resize', () => paint(params.get('bg') ?? 'dawn'));
open[screen]();
const inParty = screen === 'solo' || screen === 'team';
crowd.sit(inParty ? party.code : match.code, (inParty ? members : field.filter((r) => !r.ai)).filter((r) => r.id !== ME).map((r) => r.id));
visit(owners);
if (screen === 'team') for (const [id, text] of LINES.slice(0, number('chat', 3))) say(id, text);
if (has('hold')) frozen = now();
if (has('sheet')) document.querySelector(`.screen.on [data-act="ranked-${params.get('sheet')}"]`).click();
window.preview = { ui, crowd, log, party, match, members, say, send, show, now, account: owners.account, set error(text) { error = text; }, set frozen(v) { frozen = v; } };
