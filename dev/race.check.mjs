// Plays the race screens the way a person does and checks what they would see.
// NO_HMR=1 npx vite --port 3118 --strictPort, then: node dev/race.check.mjs [keys] [tidy] [touch] [hud]
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const base = process.env.URL || 'http://localhost:3118', groups = process.argv.slice(2), wants = (name) => !groups.length || groups.includes(name);
const chrome = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let passes = 0, failures = 0;
const check = (name, ok, detail) => { if (ok) passes++; else { failures++; console.log(`FAIL ${name}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`); } };

const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--mute-audio'] });
const page = await browser.newPage(), cdp = await page.createCDPSession();
page.on('pageerror', (e) => check(`no page errors`, false, e.message));

const DESK = [1600, 900], PHONES = { landscape: [844, 390], portrait: [390, 844], short: [667, 320], small: [360, 616], tablet: [1180, 820], tabletTall: [820, 1180] };
async function open(query, [width, height] = DESK, touch = false) {
  await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
  const insets = !touch ? {} : width === 844 ? { left: 47, right: 47, bottom: 21, top: 0 } : height === 844 ? { left: 0, right: 0, bottom: 34, top: 47 } : {};
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
  await page.goto(`${base}/dev/race.html?${query}${touch ? '&input=touch' : ''}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await wait(450);
  return insets;
}
const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); await wait(60); };
const reports = (action) => page.evaluate((a) => preview.log.filter(([name]) => name === a).map(([, data]) => data ?? null), action);
const focused = () => page.evaluate(() => { const n = document.activeElement; return { act: n.dataset.act ?? n.name, map: n.dataset.map, shown: n.checkVisibility({ visibilityProperty: true }), marked: Boolean(n.closest('.is-focus')) }; });
const text = (selector) => page.evaluate((s) => document.querySelector(s)?.innerText.trim(), selector);
const seen = (selector) => page.evaluate((s) => Boolean(document.querySelector(s)?.checkVisibility({ visibilityProperty: true, opacityProperty: true })), selector);
const screen = () => page.evaluate(() => document.querySelector('.ah-ui').dataset.screen);
const tap = async (selector) => {
  const at = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, selector);
  await page.touchscreen.tap(at.x, at.y);
  await wait(80);
};

async function keys() {
  await open('screen=title');
  await press('ArrowRight');
  check('arrows reach Race online on the title', (await focused()).act === 'race-open');
  await press('Enter');
  check('Enter on it opens the race menu', await seen('.race-home') && (await reports('open')).length === 1);
  check('Quick race has the focus', (await focused()).act === 'race-quick');
  await press('Escape');
  check('Esc goes back to the title', !(await seen('.race-home')) && (await reports('close')).length === 1);
  await press('KeyR');
  check('R opens it too', await seen('.race-home'));

  await page.click('[name="name"]');
  await page.keyboard.type('Wasd <b>R</b> 12345678');
  check('letters go into the name, not the menu', await page.evaluate(() => document.activeElement.name === 'name'));
  await press('Enter');
  const [profile] = (await reports('profile')).slice(-1);
  check('the name is cleaned and reported', profile?.name === 'Wasd bRb' || (profile?.name.length <= 14 && !/[<>]/.test(profile.name)), profile);
  check('Enter in the name leads to Quick race', (await focused()).act === 'race-quick');
  await page.click('.swatch[data-colour="4"]');
  check('a colour is picked and named', (await text('.swatch-label')).includes('Lime') && (await reports('profile')).at(-1).color === 4);

  await page.click('[name="code"]');
  await page.keyboard.type('zzz');
  check('three letters do not join yet', (await reports('join')).length === 0);
  await page.keyboard.type('z');
  check('the fourth letter joins', (await reports('join'))[0]?.code === 'ZZZZ');
  await wait(500);
  check('a wrong code says so in words', /no room ZZZZ/.test(await text('.find-error')), await text('.find-error'));
  await page.evaluate(() => {
    const input = document.querySelector('[name="code"]'), data = new DataTransfer();
    data.setData('text', 'https://aero.example/?room=KITE');
    input.value = '';
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  check('a pasted invite link joins its room', (await reports('join')).at(-1).code === 'KITE');
  await wait(600);
  check('and the lobby opens', await screen() === 'lobby');

  await open('screen=lobby&fresh&solo&private&host');
  check('the first map has the focus', (await focused()).map === '5');
  await press('ArrowRight', 'ArrowDown');
  check('arrows walk the wall of maps', (await focused()).map === '2', await focused());
  await press('Enter');
  check('Enter votes for it', (await reports('vote'))[0]?.map === 2 && await seen('.map[data-map="2"] .map-votes .chip'));
  check('my vote is marked with words, not only colour', (await text('.map[data-map="2"]')).includes('Your vote'));
  check('the leader is named', (await text('.map[data-map="2"]')).includes('Leading'));
  await page.evaluate(() => { preview.people[0].vote = 5; preview.send(); });
  check('a level vote is called a tie', (await text('.map[data-map="5"]')).includes('Tied'));
  check('new votes do not move the focus', (await focused()).map === '2');
  await press('KeyR');
  check('R gets ready', (await reports('ready'))[0]?.on === true && await page.evaluate(() => document.querySelector('.slab').getAttribute('aria-pressed')) === 'true');
  await press('KeyR');
  check('R again takes it back', (await reports('ready'))[1]?.on === false);
  await press('Digit2');
  check('2 sends the second emote', (await reports('emote'))[0]?.index === 1);
  const walked = new Set();
  for (const key of ['ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft', 'ArrowDown', 'ArrowDown']) { await press(key); const f = await focused(); walked.add(f.act); check('the focus is always on screen', f.shown && f.marked, f); }
  await page.evaluate(() => document.querySelector('.lobby [data-emote="1"]').focus());
  await press('ArrowDown');
  walked.add((await focused()).act);
  for (const act of ['race-vote', 'race-invite', 'race-bots', 'race-emote', 'race-ready', 'race-leave']) check(`arrows reach ${act}`, walked.has(act), [...walked]);
  await page.evaluate(() => { document.querySelector('[data-act="race-start"]').focus(); preview.room.host = 1; preview.send(); });
  await wait(60);
  check('losing the host seat does not lose the focus', (await focused()).shown, await focused());
  await press('Escape');
  check('Esc asks first', (await reports('leave')).length === 0 && /again/.test(await text('.lobby [data-act="race-leave"]')));
  await press('Escape');
  check('Esc again leaves', (await reports('leave')).length === 1 && await screen() === 'menu');

  await open('screen=lobby');
  await page.evaluate(() => { preview.people[0].name = '<img src=x onerror=window.hacked=1>'; preview.send(); preview.go('load'); preview.go('grid'); });
  await wait(300);
  check('a name is only ever text', await page.evaluate(() => !window.hacked && !document.querySelector('.seat img, .loaders img, .rank img, .plate img') && document.querySelector('.seat-name').textContent.includes('<img')));

  await open('screen=tie&at=2.9');
  check('the draw names the maps as they pass', await seen('.reel'));
  await wait(720);
  check('the draw stops on the winner as the time runs out', await text('.stage-name') === 'Cinder Maw' && await page.evaluate(() => {
    const frame = document.querySelector('.reel-frame').getBoundingClientRect(), card = document.querySelector('.reel-card.on').getBoundingClientRect();
    return Math.abs(frame.x + frame.width / 2 - card.x - card.width / 2) < 3 && card.width > 100 && document.querySelector('.reel-card.on .pic').dataset.biome === 'ember';
  }));

  await open('screen=results&at=0');
  await wait(1900);
  const order = () => page.evaluate((s) => [...document.querySelectorAll(s)].sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y).map((n) => n.innerText.replace(/\s+/g, ' ').trim()), '.table-cup .tr');
  check('the cup table starts with the points from before', (await order())[0].endsWith('18'), await order());
  await wait(4600);
  check('the points land and the table sorts itself', (await order())[0].endsWith('28') && (await order())[3].includes('Captain Gust'), await order());
  await open('screen=cup&mine');
  check('a cup win is said out loud', await text('.champ-over') === 'You win the cup' && await seen('.champ-name'));
  await page.evaluate(() => { preview.room.round++; preview.go('lobby'); });
  await wait(60);
  check('the lobby comes back by itself', await screen() === 'lobby');
}

// Every visible word sits inside the safe area and clear of all others, and every button takes a finger.
const audit = (insets, touch) => page.evaluate(({ left = 0, right = 0, top = 0, bottom = 0 }, touch) => {
  const bad = [], leaves = [], root = document.querySelector('.ah-ui'), shown = (n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent.trim(), node = walk.currentNode.parentElement;
    if (!text || !shown(node) || node.closest('.veil, svg, .plates, .runners, .scraps, .lock, .tr-place')) continue;
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    const clip = node.getBoundingClientRect(), clips = getComputedStyle(node).overflow !== 'visible';
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue;
      // A line's box is taller than its letters, most of all in huge type.
      const box = { left: clips ? Math.max(r.left, clip.left) : r.left, right: clips ? Math.min(r.right, clip.right) : r.right, top: r.top + r.height * 0.22, bottom: r.bottom - r.height * 0.16 };
      leaves.push({ text, node, box, height: box.bottom - box.top });
      if (box.left < left - 2 || box.right > innerWidth - right + 2 || box.top < top - 4 || box.bottom > innerHeight - bottom + 4) bad.push(`"${text}" leaves the safe area`);
    }
  }
  leaves.forEach((a, i) => leaves.slice(i + 1).forEach((b) => {
    if (a.node === b.node) return;
    const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
    if (x > 3 && y > Math.min(a.height, b.height) * 0.4) bad.push(`"${a.text}" covers "${b.text}"`);
  }));
  if (touch) {
    for (const b of root.querySelectorAll('button, .field')) {
      if (!shown(b) || b.closest('[inert]')) continue;
      const r = b.getBoundingClientRect();
      if (r.height < 43.5 || r.width < 43.5) bad.push(`"${b.textContent.trim() || b.ariaLabel}" is only ${Math.round(r.width)} by ${Math.round(r.height)}`);
    }
    for (const k of root.querySelectorAll('kbd')) if (shown(k)) bad.push(`shows the key ${k.textContent}`);
  }
  return [...new Set(bad)];
}, insets, touch);

async function tidy() {
  const sizes = [['desk', DESK, false], ['720p', [1280, 720], false], ['wide', [2560, 1080], false], ...Object.entries(PHONES).map(([name, size]) => [name, size, true])];
  const looks = { home: 'screen=home&code=KIT', 'home error': 'screen=home&error', lobby: 'screen=lobby&private&host&hold', 'lobby untimed': 'screen=lobby&private&host&solo&players=2', 'lobby open': 'screen=lobby&hold', 'lobby long names': 'screen=lobby&long&private&hold', load: 'screen=load&hold', won: 'screen=draw&at=2&hold', results: 'screen=results&at=2.4&hold', cup: 'screen=cup&hold', pause: 'screen=pause', watch: 'screen=race&at=30&watch&empty', race: 'screen=race&at=30' };
  for (const [where, size, touch] of sizes) for (const [name, query] of Object.entries(looks)) {
    const insets = await open(query, size, touch);
    if (['results', 'cup'].includes(name)) await wait(1500);
    const bad = await audit(insets, touch);
    check(`${name} is tidy on ${where}`, !bad.length, bad.slice(0, 6));
  }
}

async function touch() {
  for (const [where, size] of Object.entries(PHONES)) {
    await open('screen=race&at=30', size, true);
    const boxes = await page.evaluate(() => {
      const nodes = [...document.querySelectorAll('.touch [data-control], .hud [data-control], .clock-main, .race-hud :is(.place, .ranks, .way, .state)')].filter((n) => n.checkVisibility({ visibilityProperty: true }) && n.getBoundingClientRect().width);
      const list = nodes.map((n) => [n.dataset.control ?? n.className, n.getBoundingClientRect()]), bad = [];
      list.forEach(([a, p], i) => list.slice(i + 1).forEach(([b, q]) => { if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) bad.push(`${a} and ${b}`); }));
      return { bad, names: list.map(([n]) => n) };
    });
    check(`nothing covers the controls on ${where}`, !boxes.bad.length, boxes.bad);
    check(`the item button is there on ${where}`, boxes.names.includes('item'));
    await tap('.touch [data-control="item"]');
    check(`it reports a press on ${where}`, (await reports('press')).includes('item'));
    await tap('.touch [data-control="restart"]');
    check(`the emote button opens the tray on ${where}`, await seen('.tray') && !(await reports('press')).includes('restart'));
    const tray = await page.evaluate(() => [...document.querySelectorAll('.tray button')].every((b) => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= innerWidth; }));
    check(`the tray fits thumbs on ${where}`, tray);
    await tap('.tray [data-emote="3"]');
    check(`a tap sends one and closes it on ${where}`, (await reports('emote'))[0]?.index === 3 && !(await seen('.tray')));
  }
  await open('screen=race&at=30&watch', PHONES.landscape, true);
  await tap('.watching [data-step="1"]');
  check('a watcher can go to the next racer by touch', (await reports('watch'))[0]?.step === 1);
  check('a watcher has no hooks in the way', !(await seen('.touch [data-control="left"]')) && await seen('.touch [data-control="pause"]'));
  await page.evaluate(() => { preview.ui.race.close(); preview.ui.showGame(preview.ui.course); });
  await wait(100);
  check('after a race the solo controls are back and the item button is gone', await seen('.touch [data-control="left"]') && !(await seen('.touch [data-control="item"]')) && !(await seen('.race-hud')));
  await open('screen=editor', PHONES.landscape, true);
  check('the layout editor has the item button', await seen('.editor [data-control="item"]'));
}

async function hud() {
  await open('screen=race&at=30');
  await press('Digit6', 'KeyD');
  check('6 sends the last emote, D is left to the game', (await reports('emote'))[0]?.index === 5 && (await reports('watch')).length === 0);
  await page.evaluate(() => { preview.still = { ...preview.still, watching: 3, finished: true }; });
  await wait(80);
  await press('ArrowLeft', 'KeyD');
  check('arrows change who you watch', JSON.stringify((await reports('watch')).map((d) => d.step)) === '[-1,1]');
  check('the bar says who', (await text('.watching p')).endsWith('Juno'));
  const middle = await page.evaluate(() => [...document.querySelectorAll('.race-hud :is(.place, .ranks, .way, .notices > *, .states, .held, .held-text), .watching')].filter((n) => n.checkVisibility()).filter((n) => { const r = n.getBoundingClientRect(); return r.width && r.left < innerWidth * 0.66 && r.right > innerWidth * 0.34 && r.top < innerHeight * 0.7 && r.bottom > innerHeight * 0.3; }).map((n) => n.className));
  check('the middle of the view is free', !middle.length, middle);

  await open('screen=race&at=30');
  await wait(3800);
  const idle = await page.evaluate(() => new Promise((done) => {
    let writes = 0;
    const seen = new MutationObserver((list) => { writes += list.length; });
    seen.observe(document.querySelector('.race-hud'), { subtree: true, childList: true, characterData: true, attributes: true });
    let frames = 0;
    const step = () => (++frames < 60 ? requestAnimationFrame(step) : done(writes));
    requestAnimationFrame(step);
  }));
  check('a frame where nothing changed writes nothing', idle === 0, idle);
  const cost = await page.evaluate(() => {
    const { ui, still } = preview, live = structuredClone(still), n = 2000, t = performance.now();
    for (let i = 0; i < n; i++) {
      for (const tag of live.tags) { tag.x += 1.3; tag.y += 0.7; if (tag.x > innerWidth) tag.x = 0; if (tag.y > innerHeight) tag.y = 0; }
      for (const row of live.standings) row.s += 0.4;
      ui.race.frame(1 / 165, live);
    }
    return (performance.now() - t) / n;
  });
  console.log(`one busy HUD frame takes ${cost.toFixed(3)} ms of script`);
  check('a busy frame is a small part of 6 ms', cost < 0.4, cost);

  await open('screen=race&at=30&hold');
  const number = await page.evaluate(() => { preview.ui.race.count(3); const n = document.querySelector('.count > b'); return { text: n.textContent, opacity: getComputedStyle(n).opacity }; });
  check('the count is there on the very call', number.text === '3' && number.opacity === '1', number);
  await page.evaluate(() => preview.ui.race.count(0));
  check('zero says GO', await text('.count > b') === 'GO');
  await page.evaluate(() => { preview.ui.showPause({ race: true }); });
  await wait(400);
  check('a race pause offers no restart', await seen('.pause [data-act="race-leave"]') && !(await seen('.pause [data-act="restart"]')) && !(await seen('.pause [data-act="to-courses"]')));
  await page.evaluate(() => preview.go('race'));
  check('news from the room does not close the pause menu', await screen() === 'pause');
  await page.evaluate(() => { preview.ui.showPause(); });
  await wait(400);
  check('a solo pause is as it was', await seen('.pause [data-act="restart"]') && !(await seen('.pause [data-act="race-leave"]')));

  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await open('screen=tie&at=0.5');
  check('without motion the draw simply shows the winner', await text('.stage-name') === 'Cinder Maw');
  await open('screen=cup');
  check('without motion there is no confetti', await page.evaluate(() => !document.querySelector('.scraps i')) && await seen('.champ-name'));
  await page.emulateMediaFeatures([]);
}

try {
  for (const group of [keys, tidy, touch, hud]) if (wants(group.name)) await group();
} catch (e) { check('ran to the end', false, e.message); } finally { await browser.close(); }
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
