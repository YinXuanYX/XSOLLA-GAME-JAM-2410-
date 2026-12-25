// Interface preview with mock data.
// ui.html?screen=title|courses|hud|endless|pause|results|settings|editor|profile|shop|board&bg=dawn|storm|night|cloud|busy&input=touch
//   &tab=runs, &part=crest, &sure (Delete was pressed once) for the profile   &map=id for the leaderboard   &all (every course)
//   &tab=skin (or purse), &see=skin:sugar, &sure (Buy was pressed once) for the shop
//   &said=placed|worse|refused|cut|never: what the server answered to the run on the results, with &pay=225 (what the run has paid)
// dev/accounts.js has the options for the account and the leaderboard.
import { UI } from '../src/ui/UI.js';
import COURSE_LIST from 'virtual:course-cards';
import { makeOwners, payOf } from './accounts.js';
import { visit } from './friends.js';

const params = new URLSearchParams(location.search);
const screen = params.get('screen') || 'title';

const SKIES = {
  dawn: { stops: ['#2f8f9d', '#7cc4bd', '#ffe0a3', '#ffc27a'], cloud: '#fff4e2', shade: '#e6b99a', land: '#5b8f5a' },
  storm: { stops: ['#171233', '#372a63', '#6b4d91', '#3a2c5c'], cloud: '#5d4a86', shade: '#231a42', land: '#15102b' },
  night: { stops: ['#081634', '#123a70', '#3f7fb5', '#1c4a7c'], cloud: '#5f92c4', shade: '#173a68', land: '#dceaf6' },
  cloud: { stops: ['#eef5fa', '#f7fafc', '#ffffff', '#f3f7fa'], cloud: '#ffffff', shade: '#d9e6ee', land: '#ffffff' },
  busy: { stops: ['#2aa3c4', '#ffffff', '#ffd27a', '#2b5a3e'], cloud: '#ffffff', shade: '#46627c', land: '#e8f3ff' },
};

function paintSky(name) {
  const canvas = document.getElementById('sky');
  const w = (canvas.width = innerWidth);
  const h = (canvas.height = innerHeight);
  const g = canvas.getContext('2d');
  const sky = SKIES[name] || SKIES.dawn;
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const wash = g.createLinearGradient(0, 0, 0, h);
  sky.stops.forEach((c, i) => wash.addColorStop(i / (sky.stops.length - 1), c));
  g.fillStyle = wash;
  g.fillRect(0, 0, w, h);
  const banks = name === 'busy' ? 26 : 13;
  for (let i = 0; i < banks; i++) {
    const cx = rand() * w;
    const cy = h * (0.15 + rand() * 0.8);
    const size = h * (0.05 + rand() * 0.1);
    for (const [tone, dy] of [[sky.shade, 0.3], [sky.cloud, 0]]) {
      g.fillStyle = tone;
      g.globalAlpha = 0.75;
      for (let p = 0; p < 9; p++) {
        g.beginPath();
        g.ellipse(cx + (p - 4) * size * 0.7, cy + dy * size + Math.sin(p * 2.1) * size * 0.2, size * (0.9 - Math.abs(p - 4) * 0.13), size * (0.6 - Math.abs(p - 4) * 0.09), 0, 0, 7);
        g.fill();
      }
    }
  }
  g.globalAlpha = 1;
  g.fillStyle = sky.land;
  for (let i = 0; i < (name === 'busy' ? 9 : 4); i++) {
    const x = w * (0.1 + rand() * 0.85);
    const y = h * (0.35 + rand() * 0.5);
    const r = h * (0.05 + rand() * 0.08);
    g.beginPath();
    g.moveTo(x - r * 1.6, y);
    g.quadraticCurveTo(x, y - r * 0.4, x + r * 1.6, y);
    g.lineTo(x + r * 0.2, y + r * 2);
    g.lineTo(x - r * 0.3, y + r * 1.7);
    g.fill();
  }
}

const COURSES = [
  { id: 1, name: 'First Light', tagline: 'Learn the rhythm. Red, blue, release.', biome: 'dawn', endless: false, medals: { author: 34.2, gold: 38, silver: 46, bronze: 60 } },
  { id: 2, name: 'Stormcrown', tagline: 'Twice round the tower. Then fall off it.', biome: 'storm', endless: false, medals: { author: 48.5, gold: 54, silver: 66, bronze: 85 } },
  { id: 3, name: 'Moonwake', tagline: 'Crystal caves, moving lanterns and a whale.', biome: 'night', endless: false, medals: { author: 58, gold: 65, silver: 79, bronze: 100 } },
  { id: 4, name: 'Stormchase', tagline: 'The storm is right behind you. How far can you get?', biome: 'storm', endless: true, medals: { author: 5000, gold: 3000, silver: 1800, bronze: 900 } },
];
const SPLITS = [4.12, 7.9, 11.35, 14.88, 19.02, 23.4, 27.71, 31.05, 34.66, 36.42]
  .map((time, i) => ({ time, delta: [-0.12, -0.31, 0.08, 0.22, -0.05, -0.4, -0.62, -0.51, -0.77, -0.84][i] }));
const RECORDS = params.has('fresh') ? {} : {
  1: { best: 36.42, medal: 'gold' },
  2: { best: 63.08, medal: 'silver' },
  4: { best: 5230, medal: 'author' },
};
const every = params.has('all') || ['profile', 'shop', 'board'].includes(screen), owners = makeOwners(params, COURSE_LIST);
const LIST = every ? COURSE_LIST : COURSES, records = () => (every ? owners.save.records : RECORDS);
const RINGS = SPLITS.map(({ time }) => time / SPLITS.at(-1).time);
let settings = { hudSize: Number(params.get('size')) || 1, crosshair: params.get('cross') ?? 'arcs', speedUnit: params.get('unit') ?? 'ms', sensitivity: 1, master: 0.8, music: 0.7, sfx: 0.9, fov: 75, invertY: false, shake: 1, quality: 'auto' };


// Where the time went, on &gates=29 parts, held against the best run or with &against=gold a medal.
const reviewed = () => {
  const count = Number(params.get('gates')) || SPLITS.length;
  let sum = 0;
  return { against: params.get('against') ?? 'best', parts: Array.from({ length: count }, (_, i) => {
    const falls = Number(i === Math.floor(count * 0.55)), lost = falls ? 1.62 : Math.sin(i * 2.7) * 0.42 - 0.2;
    return { time: (i + 1) * 3.64, delta: sum += lost, lost, falls };
  }) };
};
const results = (over = {}) => ({
  course: COURSES[0], time: 36.42, best: 37.26, isBest: true, medal: 'gold', nextMedal: { name: 'author', time: 34.2 },
  review: reviewed(), topSpeed: 91.4, bestFlow: 0.94, falls: 1, motes: 41, totalMotes: 56, distance: 0, nextCourseId: 2, ...over,
});

const log = [];
const note = (name) => (...args) => {
  log.push([name, ...args]);
  if (log.length > 200) log.shift();
};

let course = COURSES[0];
let state = { ...mockHud(0) };
let running = false;
let frozen = null;

const REPLY = owners.crowd.replies();
const ui = new UI({
  onStart: (id) => { note('onStart')(id); play(LIST.find((c) => c.id === id)); },
  onRestart: () => { note('onRestart')(); play(course); },
  onResume: () => { note('onResume')(); ui.showGame(course); running = true; },
  onMenu: () => { note('onMenu')(); running = false; ui.showMenu({ courses: LIST, records: records(), settings }); },
  onProfile: note('onProfile'),
  onSettings: (next) => { note('onSettings')(next); settings = next; },
  onHover: note('onHover'),
  onSelect: note('onSelect'),
  onLook: note('onLook'),
  onRace: (action, data) => { note('onRace')(action, data); REPLY[action]?.(data); },
  onPress: (action) => { note('onPress')(action); if (action === 'pause') { running = false; ui.showPause(); } },
});
ui.setInput(params.get('input') || 'mouse');
ui.join(owners);
if (every) owners.save.listen((what) => { if (what === 'records') ui.showRecords(records()); });

function mockHud(t) {
  const beat = t % 2.4;
  const side = Math.floor(t / 1.2) % 2 ? 'right' : 'left';
  const speed = 62 + Math.sin(t * 0.9) * 26 + Math.sin(t * 7) * 1.5;
  return {
    time: t,
    speed,
    flow: 0.5 + Math.sin(t * 0.4) * 0.5,
    charges: Math.floor(t / 3) % 4,
    maxCharges: 3,
    gate: Math.min(10, Math.floor(t / 3.6)),
    totalGates: 10,
    guide: { rings: RINGS, along: Math.min(1, t / 37), ghost: params.has('fresh') ? null : Math.min(1, (t + Math.sin(t / 4)) / 37),
      gap: params.has('fresh') ? null : -Math.sin(t / 4), medal: params.has('fresh') && t > 2 ? ['silver', 'gold', 'author'][Math.floor(t / 6) % 3] : null },
    distance: t * 58,
    threat: 0.5 + Math.sin(t * 0.5) * 0.5,
    best: 37.26,
    left: beat < 0.9,
    right: beat > 1.2 && beat < 2.1,
    target: {
      locked: true,
      side,
      sync: beat % 1.2 > 0.5,
      x: innerWidth * (side === 'left' ? 0.4 : 0.61) + Math.sin(t * 2) * 20,
      y: innerHeight * 0.36 + Math.cos(t * 1.7) * 24,
      distance: 46 - (t % 1.2) * 20,
      kind: 'lantern',
    },
  };
}

function play(next) {
  course = next;
  state = mockHud(0);
  running = true;
  ui.showGame(course);
}

let last = performance.now();
let clock = 0;
let fired = -1;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (running) {
    clock = frozen ? clock : clock + dt;
    const hud = frozen ? { ...mockHud(clock), ...frozen } : mockHud(clock);
    if (course.endless && !frozen?.best) hud.best = 5230;
    ui.update(dt, hud);
    const beat = Math.floor(clock / 1.8);
    if (!frozen && beat !== fired) {
      fired = beat;
      const n = beat % 6;
      if (n % 2 === 0 && !course.endless) ui.split({ delta: n === 0 ? -0.42 : 0.31, index: n + 1, total: 10 });
      ui.toast(...[['Sync', 'sync'], ['Near miss', 'near'], ['Flow rising', 'flow'], ['Sync', 'sync'], ['Too low', 'warn'], ['Checkpoint', 'info']][n]);
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

window.addEventListener('keydown', (e) => {
  if (running && e.code === 'Escape' && !e.defaultPrevented) { running = false; ui.showPause(); }
  if (running && e.code === 'KeyF') { running = false; ui.showResults(results()); }
  if (running && e.code === 'KeyV') ui.veil(true).then(() => ui.veil(false));
});

// Hold the HUD on one exact state for a still picture.
function still(over = {}, extras = {}) {
  frozen = over;
  clock = extras.clock ?? 21.35;
  running = true;
  ui.showGame(course);
}

const menu = () => { ui.showMenu({ courses: LIST, records: records(), settings }); ui.flying(LIST[0]); };
const SAID = { placed: { better: true, best: 36.42, place: 3, of: 12 }, worse: { better: false, best: 35.9, place: 3, of: 12 }, refused: { refused: true }, cut: null };
const answer = (said) => SAID[said] && { ...SAID[said], pay: payOf(params, 'best') };
const sent = () => { const said = params.get('said'); return said === null ? {} : { placed: said === 'never' ? new Promise(() => {}) : Promise.resolve(answer(said)), isBest: said !== 'worse' }; };
const open = {
  title: menu,
  courses: () => { menu(); document.querySelector('[data-act="courses"]').click(); },
  hud: () => (ui.settings.load(settings), params.has('live')) ? play(COURSES[0]) : still({ speed: 68, charges: 2, flow: 0.62, left: true, right: false }),
  endless: () => { course = COURSES[3]; if (params.has('live')) play(course); else still({ speed: 84, charges: 3, flow: 0.9, threat: 0.82, distance: 2384 }); },
  pause: () => { ui.showGame(course); ui.showPause(); },
  results: () => ui.showResults(results(sent())),
  profile: () => {
    menu();
    document.querySelector('[data-act="profile"]').click();
    if (params.has('tab')) document.querySelector(`[data-tab="${params.get('tab')}"]`).click();
    if (params.has('part') && params.get('part') !== 'skin') {
      document.querySelector('.tabs [data-tab="look"]').click();
      document.querySelector(`.part[data-id="${params.get('part')}"]`).click();
    }
    if (params.has('sure')) document.querySelector('[data-act="me-erase"]').click();
  },
  shop: () => {
    menu();
    document.querySelector('.main[data-act="shop"]').click();
    if (params.has('tab')) document.querySelector(`[data-act="shop-tab"][data-id="${params.get('tab')}"]`).click();
    if (params.has('see')) document.querySelector(`.good[data-id="${params.get('see')}"]`).click();
    if (params.has('sure')) document.querySelector('.ware [data-act="shop-buy"]').click();
  },
  board: () => { menu(); ui.visit(`board-${params.get('map') ?? 1}`); },
  settings: () => { menu(); document.querySelector('.to-settings').click(); },
  editor: () => { open.pause(); document.querySelector('.pause [data-act="layout"]').click(); },
};

let bg = params.get('bg') || 'dawn';
paintSky(bg);
addEventListener('resize', () => paintSky(bg));
open[screen]();
visit(owners);

window.preview = { ...owners, ui, log, results, still, play, open, COURSES, paintSky: (name) => paintSky((bg = name)), get settings() { return settings; } };
