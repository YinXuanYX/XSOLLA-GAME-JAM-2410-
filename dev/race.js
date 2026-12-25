// Every race screen with a fake room. No server and no game.
// race.html?screen=home|lobby|draw|tie|load|grid|race|results|cup|title|pause|live
//   &bg=bright|dark|busy  &input=touch  &players=1..8  &long (long names)  &private  &host  &watch  &solo (untimed)
//   &chat=0..8 (lines said so far, 5 by default)  &talk (the chat is open)  &at=seconds into the phase  &hold (freeze the clock)  &speed=2 (live mode)
//   &pay=115 (what the race on the results has paid)   dev/accounts.js has the options for the account, for what is behind the title screen
// window.preview has the ui, the room, a log of everything the UI reported, and `go(phase)`.
import { UI } from '../src/ui/UI.js';
import { BOT_LEVELS, LAST_CALL_MS, PHASES, POINTS, drawMap, rollItem } from '../src/net/protocol.js';
import { CRESTS, SCARVES, SKINS } from '../src/net/looks.js';
import { tally, voteChoices } from '../src/ui/race/logic.js';
import { COURSES, COURSE_LIST, RACE_LIST } from '../src/world/courses.js';
import { makeOwners, payOf } from './accounts.js';
import { visit } from './friends.js';

const params = new URLSearchParams(location.search), has = (name) => params.has(name);
const number = (name, fallback) => Number(params.get(name) ?? fallback);
const screen = params.get('screen') || 'lobby';

const SKIES = {
  bright: ['#5fb7e8', '#cfeaf2', '#fff6df', '#ffe2ae'],
  dark: ['#070618', '#1a1440', '#3d1f5c', '#0c0a22'],
  busy: ['#2aa3c4', '#ffffff', '#ffd27a', '#2b5a3e'],
};
function paint(name) {
  const canvas = document.getElementById('sky'), w = (canvas.width = innerWidth), h = (canvas.height = innerHeight), g = canvas.getContext('2d');
  const wash = g.createLinearGradient(0, 0, 0, h), sky = SKIES[name] ?? SKIES.bright;
  let seed = 9;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  sky.forEach((c, i) => wash.addColorStop(i / 3, c));
  g.fillStyle = wash;
  g.fillRect(0, 0, w, h);
  if (name === 'dark') {
    for (let i = 0; i < 34; i++) {
      const x = rand() * w, top = h * (0.2 + rand() * 0.5), wide = w * (0.02 + rand() * 0.05);
      g.fillStyle = `rgb(${14 + i % 9} 12 ${36 + i % 20})`;
      g.fillRect(x, top, wide, h);
      for (let k = 0; k < 26; k++) { g.fillStyle = ['#ff7ac0', '#5fe3ff', '#ffd98a'][k % 3]; g.fillRect(x + rand() * wide * 0.85, top + rand() * h * 0.7, 3 + rand() * 9, 2.5); }
    }
    return;
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgb(255 255 255 / ${0.25 + rand() * 0.5})`;
    g.beginPath();
    g.ellipse(rand() * w, h * (0.1 + rand() * 0.9), w * 0.07, h * 0.05, 0, 0, 7);
    g.fill();
  }
  for (let i = 0; i < 7; i++) {
    const x = rand() * w, y = h * (0.35 + rand() * 0.5), r = h * 0.09;
    g.fillStyle = '#4f8a55';
    g.beginPath(); g.moveTo(x - r * 1.5, y); g.quadraticCurveTo(x, y - r * 0.5, x + r * 1.5, y); g.lineTo(x, y + r * 1.6); g.fill();
  }
}

const NAMES = has('long') ? ['WWWWWWWWWWWWWW', 'Maximilian Wmm', 'Kite Conductor', 'Mmmmmmmmmmmmmm', 'Jörg-Åke 1234', 'Very Long Name', 'Skyhook Wizard', 'Wanderlust Wow']
  : ['Mika', 'Swift Heron', 'Juno', 'Pip', 'Captain Gust', 'Ozzy', 'Lark', 'Bramble'];
const ME = 2, count = Math.max(1, Math.min(8, number('players', 8)));
const people = NAMES.slice(0, count).map((name, i) => ({
  id: i + 1, name, look: { skin: SKINS[(i * 11 + 8) % SKINS.length].id, crest: CRESTS[(i * 2 + 1) % 7].id, scarf: SCARVES[i % 6].id }, color: [3, 0, 1, 5, 2, 4, 6, 7][i], bot: i > 3, ready: i % 3 === 0, vote: null, points: [18, 14, 13, 8, 6, 5, 3, 2][i], wins: [1, 1, 0, 0, 0, 0, 0, 0][i], online: i !== 6, racing: true,
}));
const me = count > 1 ? ME : 1;

let phaseStart = 0, offset = 0;
const speed = screen === 'live' ? number('speed', 1) : 1, began = performance.now();
const real = () => (performance.now() - began) * speed;
let frozen = null;
const now = () => frozen ?? 1e9 + real() + offset;

const room = {
  type: 'room', code: 'KITE', open: !has('private'), host: has('host') || count === 1 ? me : 1, phase: 'lobby', round: 2, endsAt: null, cup: { race: 2, of: 4, over: false }, bots: 'mixed', allows: { items: !has('bare'), assist: !has('bare') },
  maps: RACE_LIST.map((c) => c.id), players: people, map: null, tied: null, startAt: null, grid: null, results: null, awards: [{ id: 4, kind: 'hits' }, { id: 2, kind: 'climb' }, { id: 3, kind: 'photo' }],
};
const log = [];
const player = (id) => people.find((p) => p.id === id);
const send = () => ui.race.room(structuredClone(room), { me, now, courses: COURSES, invite: 'https://soar.example/#KITE' });

const LINES = [[1, 'hey! first time on this one?'], [3, 'yep, go easy on us'], [me, 'Neon is the best map, trust me'], [2, 'gg'], [4, 'who took my relic'],
  [3, 'that was me, sorry, not sorry. I will do it again as soon as I get the chance'], [1, 'one more?'], [5, 'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW']];
let lineNumber = 0;
const say = (id, text) => { const p = player(id); if (p) ui.race.say([{ n: ++lineNumber, id, name: p.name, color: p.color, text }]); };

const profile = { name: NAMES[1], color: 0 };
let home = { profile, link: 'online', error: null, code: null };
const REPLY = {
  open: () => ui.race.home(home),
  quick: () => setTimeout(() => go('lobby'), 500),
  create: () => { room.open = false; room.host = me; go('lobby'); },
  join: ({ code }) => setTimeout(() => (code === 'KITE' ? go('lobby') : ui.race.home({ ...home, error: 'No lobby has that code.' })), 400),
  profile: (p) => Object.assign(profile, p),
  vote: ({ map }) => { player(me).vote = map; send(); },
  ready: ({ on }) => { player(me).ready = on; send(); },
  option: ({ bots }) => { room.bots = BOT_LEVELS.includes(bots) ? bots : room.bots; send(); },
  allow: ({ what, on }) => { room.allows = { ...room.allows, [what]: on }; send(); },
  start: () => go('draw'),
  leave: () => { running = false; ui.race.close(); },
  emote: ({ index }) => ui.race.emote(me, index),
  chat: ({ text }) => say(me, text),
  watch: ({ step }) => { const ids = race.order.filter((id) => id !== me); race.watching = ids[(ids.indexOf(race.watching) + step + ids.length) % ids.length]; },
};

let running = false;
const ui = new UI({
  onRace: (action, data) => { log.push([action, data]); REPLY[action]?.(data); },
  onPress: (action) => { log.push(['press', action]); if (action === 'pause') ui.showPause({ race: true }); if (action === 'item') race.use = true; },
  onResume: () => ui.showGame(COURSES[room.map]),
  onHover: (id) => { if (Number.isFinite(id)) log.push(['preview', id]); }, onSelect: () => {}, onLook: () => {},
});
ui.setInput(params.get('input') || 'mouse');
const owners = makeOwners(params, COURSE_LIST), { crowd } = owners;
ui.join(owners);
Object.assign(REPLY, crowd.replies((id) => player(id)?.name, 'lobby'));

function go(phase, elapsed = 0) {
  room.phase = phase;
  phaseStart = now() - elapsed * 1000;
  room.endsAt = has('solo') && phase === 'lobby' ? null : phaseStart + PHASES[phase].ms;
  if (phase === 'lobby') { room.map = room.tied = room.results = null; race.over = false; }
  if (phase === 'draw') { room.map ??= 5; }
  if (phase === 'load') for (const p of people) p.ready = p.bot;
  if (phase === 'grid') room.startAt = room.endsAt;
  if (phase === 'grid') setUp();
  if (phase === 'results') ui.race.paid(payOf(params, 'race'));
  send();
  if (phase === 'grid') ui.race.start({ course: COURSES[room.map], players: structuredClone(people), me, length: LENGTH });
}

// ---- a race that flies itself ----

const LENGTH = 2100, LAP = 62;
const race = { t: 0, s: {}, order: people.map((p) => p.id), home: {}, watching: null, item: null, rolled: 0, ward: 0, gale: 0, jam: 0, use: false, over: false, counted: 9, fired: 0 };
function setUp() {
  room.grid = people.map((p) => p.id).reverse();
  Object.assign(race, { t: 0, s: Object.fromEntries(people.map((p, i) => [p.id, i * 3])), order: [...room.grid], home: {}, watching: null, item: null, ward: 0, gale: 0, jam: 0, counted: 9, fired: 0, lastPlace: null });
}
const pace = (id, t) => LENGTH / LAP * (1 + 0.05 * Math.sin(id * 2.3 + 0.4) + 0.32 * Math.sin(t * 0.21 + id * 1.9));
const LIVE = { place: 1, standings: [], item: null, ward: 0, gale: 0, jam: 0, draft: 0, tags: [], incoming: null, lastCall: null, watching: null, finished: false };

function live(dt) {
  for (const p of people) {
    if (race.home[p.id]) continue;
    race.s[p.id] = Math.min(LENGTH, race.s[p.id] + (race.t > 0 ? pace(p.id, race.t) * dt : 0));
    if (race.s[p.id] >= LENGTH) { race.home[p.id] = race.t; if (p.id === me) { race.watching = race.order.find((id) => id !== me && !race.home[id]) ?? null; ui.race.callout({ title: 'Finished', line: 'Watch the others come home', tone: 'good' }); } }
  }
  race.order.sort((a, b) => (race.home[a] ?? 1e9) - (race.home[b] ?? 1e9) || race.s[b] - race.s[a]);
  const lead = race.s[race.order[0]], place = race.order.indexOf(me) + 1;
  for (const key of ['ward', 'gale', 'jam']) race[key] = Math.max(0, race[key] - dt / { ward: 12, gale: 2, jam: 0.9 }[key]);
  if (race.use && race.item && race.item !== 'rolling') { if (race.item in race) race[race.item] = 1; race.item = null; }
  race.use = false;
  if (race.item === 'rolling' && race.t > race.rolled) race.item = rollItem(place - 1, people.length, Math.random());
  const first = Math.min(...Object.values(race.home));
  Object.assign(LIVE, {
    place, item: race.item, ward: race.ward, gale: race.gale, jam: race.jam, draft: Math.max(0, Math.sin(race.t * 0.7)) ** 3, watching: race.watching, finished: Boolean(race.home[me]),
    lastCall: Number.isFinite(first) ? Math.max(0, LAST_CALL_MS / 1000 - (race.t - first)) : null, incoming: race.t % 23 > 21.4 && race.t > 0 ? { from: race.order.at(-1), kind: 'bolt' } : null,
    standings: race.order.map((id) => ({ id, s: race.s[id], gap: race.t > 0 ? (lead - race.s[id]) / 34 : null, out: false, finished: Boolean(race.home[id]), state: id === 4 && race.t % 9 > 6 ? 'ward' : id === 5 && race.t % 7 > 6 ? 'jam' : null })),
    tags: race.order.filter((id) => id !== me).map((id) => {
      const ahead = race.s[id] - race.s[me], side = Math.sin(id * 3.1 + race.t * 0.3);
      return { id, distance: Math.max(4, Math.abs(ahead)), on: ahead > 0 && !race.home[id], x: innerWidth * (0.5 + side * 0.3 / (1 + ahead / 90)), y: innerHeight * (0.44 - 0.08 * Math.cos(id + race.t * 0.4)) };
    }),
  });
  return LIVE;
}
const hud = (t) => ({ time: Math.max(0, t), speed: 62 + Math.sin(t) * 24, flow: 0.5 + Math.sin(t * 0.4) * 0.5, charges: Math.floor(Math.abs(t) / 3) % 4, maxCharges: 3, gate: Math.floor(Math.max(0, t) / 7), totalGates: 9, distance: 0, threat: 0, best: null, left: t % 2 < 0.8, right: t % 2 > 1.1, target: { locked: true, side: 'right', sync: false, x: innerWidth * 0.6, y: innerHeight * 0.35, distance: 42 } });

const SCRIPT = [[4, () => ui.race.callout({ title: 'Perfect start', line: 'Everyone else is still thinking', tone: 'good' })], [7, () => { race.item = 'rolling'; race.rolled = race.t + 1.1; }], [11, () => ui.race.emote(1, 2)], [13, () => { race.use = true; }], [16, () => { race.jam = 1; ui.race.callout({ title: 'Hooks cut', line: 'Bolt from Bramble', tone: 'bad' }); }], [20, () => { race.item = 'rolling'; race.rolled = race.t + 1.1; }], [24, () => ui.race.emote(me, 1)], [27, () => { race.use = true; }], [34, () => { race.item = 'rolling'; race.rolled = race.t + 1.1; }]];

let last = performance.now();
function frame(stamp) {
  const dt = Math.min(0.1, (stamp - last) / 1000) * speed;
  last = stamp;
  const { phase } = room;
  if (running && (phase === 'grid' || phase === 'race')) {
    const left = Math.ceil((room.startAt - now()) / 1000);
    if (left <= 3 && left < race.counted && left >= 0) ui.race.count(race.counted = left);
    if (frozen === null) race.t = (now() - room.startAt) / 1000;
    ui.update(dt, hud(race.t));
    ui.race.frame(dt, STILL ?? live(frozen === null ? dt : 0));
    while (screen === 'live' && SCRIPT[race.fired]?.[0] < race.t) SCRIPT[race.fired++][1]();
  }
  if (screen === 'live' && now() > room.endsAt) advance();
  if (screen === 'live' && phase === 'race' && (Object.keys(race.home).length === people.length || LIVE.lastCall === 0)) advance();
  requestAnimationFrame(frame);
}

function score() {
  room.results = race.order.map((id, i) => ({ id, place: i + 1, time: race.home[id] ?? null, gained: POINTS[i] }));
  for (const r of room.results) { player(r.id).points += r.gained; if (r.place === 1) player(r.id).wins++; }
}
let lastMap = null;
function advance() {
  const next = { lobby: 'draw', draw: 'load', load: 'grid', grid: 'race', race: 'results', results: 'lobby' }[room.phase];
  if (next === 'draw') {
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    const { map, tied } = drawMap(tally(people, voteChoices(room.maps)).leaders, room.maps, lastMap, pick);
    room.map = lastMap = map;
    room.tied = tied;
  }
  if (next === 'results') { score(); room.cup.over = room.cup.race === room.cup.of; }
  if (next === 'lobby') {
    if (room.cup.over) for (const p of people) p.points = p.wins = 0;
    Object.assign(room.cup, { race: room.cup.race % room.cup.of + 1, over: false });
    room.round++;
    for (const p of people) { p.vote = null; p.ready = false; }
    chatter();
  }
  go(next);
}
// The others vote, change their mind and get ready.
function chatter() {
  const at = (s, fn) => setTimeout(() => { if (room.phase === 'lobby' || room.phase === 'load') { fn(); send(); } }, s * 1000 / speed);
  people.filter((p) => p.id !== me).forEach((p, i) => {
    at(1.2 + i * 1.1, () => { p.vote = room.maps[(i * 5 + p.id) % 4]; });
    at(6 + i, () => { p.ready = true; });
    if (i % 3 === 1) at(8 + i, () => { p.vote = 5; });
  });
  at(5, () => ui.race.emote(1, 0));
  LINES.slice(0, 4).forEach(([id, text], i) => at(2 + i * 2.5, () => say(id, text)));
}

let STILL = null;
const vote = (...votes) => people.forEach((p, i) => { p.vote = votes[i] ?? null; });
const wait = number('at', NaN), into = (fallback) => (Number.isFinite(wait) ? wait : fallback);
const results = () => {
  room.map = 5;
  for (const p of people) p.ready = false;
  race.order = [people[0], people[1], people[4], people[2], people[3], people[5], people[7], people[6]].filter(Boolean).map((p) => p.id);
  race.home = Object.fromEntries(race.order.slice(0, 7).map((id, i) => [id, 61.24 + [0, 0.42, 1.9, 3.31, 6.02, 9.4, 14.77][i]]));
  score();
};
const flying = () => { room.map = number('map', 5); setUp(); };
const open = {
  title: () => { ui.showMenu({ courses: Object.values(COURSES), records: {} }); ui.flying(COURSES[1]); },
  home: () => {
    open.title();
    home = { ...home, link: params.get('link') || 'online', error: has('error') ? params.get('error') || 'That lobby is full.' : null, code: params.get('code') };
    document.querySelector('[data-act="race-open"]').click();
  },
  lobby: () => { vote(5, 5, 7, 5, 6, 1, 7, 5); if (has('level')) vote(5, 7, 5, 7, 6, null, 1); if (has('fresh')) vote(); go('lobby', into(6)); },
  draw: () => { vote(5, 5, 7, 5, 6, 1, 7, 5); room.map = 5; go('draw', into(0)); },
  tie: () => { vote(5, 6, 5, 6, 7, 7); room.map = 6; room.tied = [5, 6, 7]; go('draw', into(0)); },
  load: () => { room.map = number('map', 5); go('load', into(2)); for (const p of people) if (p.id % 2) p.ready = true; send(); },
  grid: () => { flying(); running = true; go('grid', into(1.4)); },
  race: () => {
    flying();
    running = true;
    const t = into(21.5);
    go('grid');
    race.t = t;
    people.forEach((p, i) => { race.s[p.id] = LENGTH * t / LAP * 1.02 + [64, 0, 21, 150, 96, -38, -84, 12][i]; });
    room.startAt = now() - t * 1000;
    frozen = now();
    go('race');
    Object.assign(race, { item: has('empty') ? null : params.get('item') ?? 'bolt', ward: has('busy') ? 0.7 : 0, gale: has('busy') ? 0.5 : 0, watching: has('watch') ? 1 : null, counted: -1 });
    STILL = { ...live(0), draft: has('empty') ? 0 : 0.8, ...(has('busy') ? { lastCall: 23, incoming: { from: 6, kind: 'bolt' } } : {}), ...(has('jam') ? { jam: 0.6 } : {}) };
    if (has('call')) ui.race.callout({ title: 'Slingshot', line: 'Past Juno', tone: 'good' });
    if (has('count')) ui.race.count(number('count', 3));
    if (has('emote')) setTimeout(() => { ui.race.emote(1, 2); ui.race.emote(me, 1); }, 400);
  },
  results: () => { results(); go('results', into(2.6)); },
  cup: () => { results(); if (has('mine')) player(me).points = 60; room.cup = { race: 4, of: 4, over: true }; go('results', into(9)); },
  pause: () => { open.race(); ui.showPause({ race: true }); },
  editor: () => { open.pause(); document.querySelector('.pause [data-act="layout"]').click(); },
  live: () => { open.title(); running = true; Object.assign(room.cup, { race: number('race', 1) }); for (const p of people) { p.points = p.wins = 0; p.ready = false; p.online = true; } chatter(); go('lobby'); },
};

let sky = params.get('bg') || 'bright';
paint(sky);
addEventListener('resize', () => paint(sky));
open[screen]();
crowd.sit(room.code, people.filter((p) => p.id !== me && !p.bot).map((p) => p.id));
visit(owners);
if (screen !== 'live') for (const [id, text] of LINES.slice(0, number('chat', 5))) say(id, text);
if (has('talk')) ui.race.chat.open();
if (has('hold')) frozen = now();
requestAnimationFrame(frame);

window.preview = { ui, crowd, room, log, say, race, go, send, open, people, now, advance, paint: (name) => paint((sky = name)), pause: () => ui.showPause({ race: true }), set still(v) { STILL = v; }, get still() { return STILL; } };
