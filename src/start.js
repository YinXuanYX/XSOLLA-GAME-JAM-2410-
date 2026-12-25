// The page starts here, with the menus alone. They are a third of the download and ready at once. The world behind them is
// in main.js and follows while the player looks around.
import cards from 'virtual:course-cards';
import { Account } from './game/account.js';
import { Friends } from './game/friends.js';
import { moveIn } from './game/moved.js';
import { Pad } from './game/pad.js';
import { Profile } from './game/profile.js';
import { Save } from './game/save.js';
import { UI } from './ui/UI.js';

const params = new URLSearchParams(location.search), place = params.get('open'), boot = document.getElementById('boot');

const LOBBIES = { ranked: 'ranked', lobby: 'resume' };   // the places that only the game can go to

export const handheld = matchMedia('(hover: none) and (pointer: coarse)').matches;
export const courses = cards, save = new Save(), profile = new Profile();

// Until the game is there, what it should do waits in line. A picked map gets its cover at once, and the browser only
// gives the pointer or the whole screen to somebody who has just clicked.
let game = null;
const line = [];
const ask = (name) => (...args) => {
  if (game) return game[name](...args);
  if (!['onStart', 'onRace', 'onProfile'].includes(name) || args[0] === 'fit') return;
  line.push([name, args]);
  if (name !== 'onStart') return;
  ui.veil(true);
  const wait = ui.input === 'touch' ? document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }) : document.getElementById('stage').requestPointerLock?.();
  wait?.catch?.(() => {});
};
export const ui = new UI({
  ...Object.fromEntries(['onStart', 'onRestart', 'onResume', 'onMenu', 'onHover', 'onSelect', 'onLook', 'onPress', 'onRace', 'onProfile', 'onSound'].map((name) => [name, ask(name)])),
  onSettings: (s) => save.change(s),
});
ui.setInput(handheld ? 'touch' : 'mouse');
export const account = new Account({ save, profile, courses, mouse: () => ui.input === 'mouse' }), friends = new Friends({ account });
ui.join({ profile, save, account, friends, courses });
// Records change here, in another tab or on another device.
save.listen((what) => { if (what === 'records' && ui.root.dataset.screen === 'menu') ui.showRecords(save.records); });

// ---- the device in use: mouse and keyboard, touch, or a controller ----

function use(device) {
  if (device === ui.input) return;
  game?.onDevice(device);
  ui.setInput(device);
}
addEventListener('pointerdown', (e) => use(e.pointerType === 'mouse' ? 'mouse' : 'touch'), true);
addEventListener('keydown', (e) => { if (ui.input === 'pad' && !pad.owns(e)) use('mouse'); }, true);
// A mouse that only gets a nudge from the desk is not in use.
const NUDGE = 10;
let restX = null, restY = 0;
addEventListener('mousemove', (e) => {
  if (restX === null || ui.input !== 'pad') { restX = e.clientX; restY = e.clientY; }
  else if (Math.hypot(e.clientX - restX, e.clientY - restY) >= NUDGE || Math.hypot(e.movementX, e.movementY) >= NUDGE) use('mouse');
});
navigator.keyboard?.getLayoutMap?.().then((map) => ui.setLayoutMap(map)).catch(() => {});

export const pad = new Pad({
  onWake: (style) => {
    ui.setPad({ connected: pad.connected, standard: pad.hasStandard, style, nonStandard: pad.nonStandard });
    use('pad');
  },
  onConnect: (info) => ui.setPad(info),
  onDisconnect: ({ wasActive }) => { if (wasActive) game?.onUnplug(); },
  onPress: (action) => game?.onPress(action),
  onEmote: (index) => game?.onEmote(index),
  onWatch: (step) => game?.onWatch(step),
});
pad.attach();
// Asked before the game draws a frame, and from the first menu on.
const mode = { flying: false, finishing: false, solo: true, race: false, watching: false, paused: false, sheetOpen: false, activeInput: 'mouse', screenVersion: 0, readVersion: () => ui.screenVersion };
let before = performance.now();
requestAnimationFrame(function ask(now) {
  requestAnimationFrame(ask);
  const dt = Math.min(0.1, Math.max(0, now - before) / 1000);
  before = now;
  if (!pad.connected) return;
  Object.assign(mode, { sheetOpen: ui.sheetOpen, activeInput: ui.input, screenVersion: ui.screenVersion });
  game?.onPad(mode);
  pad.poll(dt, mode);
});

// The game takes over. It gives its handlers first and calls the answer once it can be asked for something.
export const take = (handlers) => () => {
  game = handlers;
  for (const [name, args] of line.splice(0)) game[name](...args);
};
// Shows the menus in front of the cover.
export const uncover = () => boot.classList.add('behind');

ui.showMenu({ courses, records: save.records, settings: save.settings });
account.start();
friends.start();
// Nobody waits for the old address. Saves that are still there come in when they come.
moveIn(save, courses).then(() => profile.refresh());
if (place) {
  // Back from Google in this tab. The account has read `signin` by now, so a reload starts clean.
  if (LOBBIES[place]) ask('onRace')(LOBBIES[place]); else ui.visit(place);
  const url = new URL(location.href);
  for (const key of ['open', 'signin']) url.searchParams.delete(key);
  history.replaceState(null, '', url);
}
// Whoever is on the way to a lobby or a map should not see the title first.
if (!['course', 'room', 'party'].some((key) => params.has(key)) && !LOBBIES[place]) uncover();

// Not before the menus are on the screen, or making the world keeps the graphics card from drawing them.
const painted = new Promise((done) => { requestAnimationFrame(() => setTimeout(done)); setTimeout(done, 400); });
painted.then(() => import('./main.js')).catch((error) => {
  console.error(error);
  const drawn = document.createElement('canvas').getContext('webgl2'), notice = document.createElement('button');
  notice.className = 'gpu-notice';
  notice.innerHTML = `${drawn ? 'The game did not load. Check your connection and try again.' : 'Your browser cannot draw the game. Turn on hardware acceleration in its settings, or try another browser.'}<b>Reload</b>`;
  notice.onclick = () => location.reload();
  ui.$('.menu').append(notice);
  uncover();
  ui.veil(false);
});
