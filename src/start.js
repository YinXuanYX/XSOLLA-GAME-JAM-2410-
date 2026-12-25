// The page starts here, with the menus alone. They are a third of the download and ready at once. The world behind them is
// in main.js and follows while the player looks around.
import cards from 'virtual:course-cards';
import { Account } from './game/account.js';
import { moveIn } from './game/moved.js';
import { Profile } from './game/profile.js';
import { Save } from './game/save.js';
import { UI } from './ui/UI.js';

const params = new URLSearchParams(location.search), place = params.get('open'), boot = document.getElementById('boot');

export const handheld = matchMedia('(hover: none) and (pointer: coarse)').matches;
export const courses = cards, save = new Save(), profile = new Profile();

// Until the game is there, what it should do waits in line. A picked map gets its cover at once, and the browser only
// gives the pointer or the whole screen to somebody who has just clicked.
let game = null;
const line = [];
const ask = (name) => (...args) => {
  if (game) return game[name](...args);
  if (!['onStart', 'onRace', 'onProfile'].includes(name)) return;
  line.push([name, args]);
  if (name !== 'onStart') return;
  ui.veil(true);
  const wait = ui.input === 'touch' ? document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }) : document.getElementById('stage').requestPointerLock?.();
  wait?.catch?.(() => {});
};
export const ui = new UI({
  ...Object.fromEntries(['onStart', 'onRestart', 'onResume', 'onMenu', 'onHover', 'onSelect', 'onLook', 'onPress', 'onRace', 'onProfile'].map((name) => [name, ask(name)])),
  onSettings: (s) => save.change(s),
});
ui.setInput(handheld ? 'touch' : 'mouse');
export const account = new Account({ save, profile, courses, mouse: () => ui.input === 'mouse' });
ui.join({ profile, save, account, courses });
// Records change here, in another tab or on another device.
save.listen((what) => { if (what === 'records' && ui.root.dataset.screen === 'menu') ui.showRecords(save.records); });

// The game takes over. It gives its handlers first and calls the answer once it can be asked for something.
export const take = (handlers) => () => {
  game = handlers;
  for (const [name, args] of line.splice(0)) game[name](...args);
};
// Shows the menus in front of the cover.
export const uncover = () => boot.classList.add('behind');

ui.showMenu({ courses, records: save.records, settings: save.settings });
account.start();
// Nobody waits for the old address. Saves that are still there come in when they come.
moveIn(save, courses).then(() => profile.refresh());
if (place) {
  // Back from Google in this tab. The account has read `signin` by now, so a reload starts clean.
  if (place === 'ranked') ask('onRace')('ranked'); else ui.visit(place);
  const url = new URL(location.href);
  for (const key of ['open', 'signin']) url.searchParams.delete(key);
  history.replaceState(null, '', url);
}
// Whoever is on the way to a lobby or a map should not see the title first.
if (!['course', 'room', 'party'].some((key) => params.has(key)) && place !== 'ranked') uncover();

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
