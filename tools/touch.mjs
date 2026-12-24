// Drives the game with real multi-touch and checks the touch controls, layout editor and phone screens.
// npx vite --port 3105 --strictPort
// node tools/touch.mjs [screens controls editor fly] [--out directory] [--url http://localhost:3105/] [--jobs 3]
// --jobs is how many browsers are open at once.
// --android runs in Chrome on a connected Android device. Set ANDROID_SERIAL when several are attached.
// With a cloned Chrome on the phone it finds the one on the screen by itself. CHROME_SOCKET overrules it.
import puppeteer from 'puppeteer-core';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : fallback);
const out = flag('--out', null), url = flag('--url', 'http://localhost:3105/'), jobs = Number(flag('--jobs', 3));
const android = args.includes('--android');
const groups = args.filter((a) => !a.startsWith('--'));
const wants = (name) => !groups.length || groups.includes(name);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (out) mkdirSync(out, { recursive: true });

const PHONES = {
  phone: { width: 844, height: 390, insets: { left: 47, right: 47, bottom: 21, top: 0 } },
  short: { width: 667, height: 320 },
  bars: { width: 806, height: 271 },   // on its side, with the bars of Chrome in view
  tall: { width: 390, height: 844, insets: { left: 0, right: 0, bottom: 34, top: 47 } },
  small: { width: 360, height: 616 },
  tablet: { width: 1180, height: 820 },
  tabletTall: { width: 820, height: 1180 },
};

let failures = 0, passes = 0;
function check(where, name, ok, detail = '') {
  if (ok) { passes++; return; }
  failures++;
  console.log(`FAIL ${where}: ${name}${detail === '' ? '' : ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`}`);
}

let browser;
const launch = () => puppeteer.launch({
  executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--mute-audio'],
});
const adb = (...a) => execFileSync('adb', [...(process.env.ANDROID_SERIAL ? ['-s', process.env.ANDROID_SERIAL] : []), ...a], { encoding: 'utf8' });

async function open(name, { settings = {}, query = '' } = {}) {
  const { insets, ...size } = PHONES[name] ?? {};
  let page;
  const target = url + query;
  if (android) {
    page = await front();
  } else {
    // One browser each: Chrome stops drawing any tab that is not in front.
    page = await (await launch()).newPage();
    await page.setViewport({ ...size, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    if (insets) await (await page.createCDPSession()).send('Emulation.setSafeAreaInsetsOverride', { insets });
  }
  page.removeAllListeners('pageerror');
  page.on('pageerror', (e) => check(name, 'no page errors', false, e.message));
  // Seeds storage once per page, so reload() still sees what the game saved
  await page.goto(target, { waitUntil: 'domcontentloaded' });
  await page.evaluate((s) => localStorage.setItem('soar.v5', JSON.stringify({ settings: s })), { ...(android ? {} : { quality: 'ultraLow' }), master: 0, ...settings });
  await reload(page);
  page.where = android ? 'android' : name;
  return page;
}

// The tab this run opened. An older game tab in the background never draws, so it must not be picked.
async function front() {
  for (const page of await browser.pages()) if (await page.evaluate(() => document.visibilityState) === 'visible') return page;
  throw new Error('no game tab is in front, is the phone unlocked?');
}

async function reload(page) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 40000 });
}

const shot = async (page, name) => { if (out) await page.screenshot({ path: join(out, `${page.where}-${name}.png`) }); };
const close = (page) => (android ? null : page.browser().close());
const mode = (page) => page.evaluate(() => game.state.mode);
// Stormchase takes 9 s to open in a browser that has never seen it.
const until = (page, fn, ...a) => page.waitForFunction(fn, { timeout: 25000 }, ...a).then(() => true, () => false);

const centre = (page, selector) => page.evaluate((s) => {
  const node = [...document.querySelectorAll(s)].find((n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  if (!node) return null;
  node.scrollIntoView({ block: 'nearest' });
  const r = node.getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}, selector);

async function tap(page, selector) {
  // Screens fade in, and a phone may take a moment to start.
  let at = await centre(page, selector);
  for (let i = 0; !at && i < 15; i++) { await wait(100); at = await centre(page, selector); }
  if (!at) return check(page.where, `${selector} is on screen`, false);
  await page.touchscreen.tap(at.x, at.y);
  await wait(60);
}

async function press(page, selector) {
  const at = await centre(page, selector);
  if (!at) { check(page.where, `${selector} is on screen`, false); return { at: { x: 1, y: 1 }, move: async () => {}, end: async () => {} }; }
  const finger = await page.touchscreen.touchStart(at.x, at.y);
  return { at, move: (dx, dy, steps = 6) => drag(finger, at, dx, dy, steps), end: () => finger.end() };
}
async function drag(finger, from, dx, dy, steps) {
  for (let i = 1; i <= steps; i++) { await finger.move(from.x + dx * i / steps, from.y + dy * i / steps); await wait(12); }
}

async function start(page, course = 1) {
  if (await page.evaluate(() => document.querySelector('.menu').dataset.view === 'title')) {
    await tap(page, '.main[data-act="courses"]');
    await until(page, () => document.querySelector('.course')?.checkVisibility({ visibilityProperty: true }));
    await wait(400);
  }
  await tap(page, `.course[data-id="${course}"]`);
  check(page.where, 'tapping a course starts it', await until(page, () => game.state.mode === 'playing' && document.querySelector('.soar-ui').dataset.screen === 'game'));
  await until(page, () => document.querySelector('.hud').checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(document.querySelector('.hud')).opacity === '1');
  await wait(android ? 1500 : 300);
}

// Every visible piece of text must sit inside the safe area and clear of all other text.
const audit = (page, insets = {}) => page.evaluate(({ left = 0, right = 0, top = 0, bottom = 0 }) => {
  const bad = [], leaves = [];
  const root = document.querySelector('.soar-ui');
  const shown = (n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const scroller = (n) => { for (let p = n; p && p !== root; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p; };
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent.trim(), node = walk.currentNode.parentElement;
    if (!text || !shown(node) || node.closest('.veil, svg, .fps')) continue;
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    const box = scroller(node)?.getBoundingClientRect();
    for (const r of range.getClientRects()) {
      if (r.width < 1) continue;
      if (box && (r.bottom > box.bottom + 1 || r.top < box.top - 1)) continue;
      leaves.push({ text, r, node });
      if (r.left < left - 1 || r.right > innerWidth - right + 1 || r.top < top - 1 || r.bottom > innerHeight - bottom + 1) bad.push(`"${text}" leaves the safe area ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`);
    }
  }
  for (let i = 0; i < leaves.length; i++) for (let j = i + 1; j < leaves.length; j++) {
    const a = leaves[i], b = leaves[j];
    if (a.node === b.node || a.node.closest('.editor') !== b.node.closest('.editor')) continue;
    const x = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), y = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (x > 2 && y > Math.min(a.r.height, b.r.height) * 0.35) bad.push(`"${a.text}" covers "${b.text}"`);
  }
  for (const b of root.querySelectorAll('button, label.row')) {
    if (!shown(b) || b.inert || b.closest('[inert]')) continue;
    const r = b.getBoundingClientRect();
    if (r.height < 40) bad.push(`"${b.textContent.trim().slice(0, 24)}" is only ${Math.round(r.height)}px tall`);
  }
  for (const k of root.querySelectorAll('kbd, .mouse')) if (shown(k)) bad.push(`shows the key "${k.textContent.trim() || 'mouse'}"`);
  if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('the page scrolls sideways');
  return [...new Set(bad)];
}, insets);

const RESULT = {
  time: 71.42, best: 73.1, isBest: true, medal: 'gold', nextMedal: { name: 'author', time: 64.2 }, topSpeed: 91.4, bestFlow: 0.94, falls: 1, motes: 41, totalMotes: 56, distance: 0, nextCourseId: 2,
  splits: [4.12, 7.9, 11.35, 14.88, 19.02, 23.4, 27.71, 31.05, 34.66, 71.42].map((time, i) => ({ time, delta: i % 2 ? 0.31 : -0.42 })),
};

async function screens(name) {
  const page = await open(name), { insets } = PHONES[name] ?? {};
  const look = async (screen) => {
    await wait(1500);
    const bad = await audit(page, insets);
    check(page.where, `${screen} screen is tidy`, !bad.length, bad.slice(0, 8));
    await shot(page, screen);
  };
  await look('title');
  check(page.where, 'the logo is clear of the menu', await page.evaluate(() => {
    const { right, bottom } = document.querySelector('.logo-type').getBoundingClientRect();
    return [...document.querySelectorAll('.main')].map((n) => n.getBoundingClientRect()).every((r) => r.left > right || r.top >= bottom);
  }));
  for (const [i, act] of ['courses', 'ranked', 'race-open', 'profile', 'soon'].entries()) check(page.where, `entry ${i + 1} of the menu can be reached`, await centre(page, `.main[data-main="${i}"][data-act="${act}"]`).then((r) => r && r.left >= 0 && r.right <= (PHONES[name]?.width ?? 1e4) && r.bottom <= (PHONES[name]?.height ?? 1e4) + 1));
  await tap(page, '.main[data-main="4"]');
  check(page.where, 'an entry that is not ready says so and stays', await page.evaluate(() => document.querySelector('.menu').dataset.view === 'title' && /still being built/.test(document.querySelector('.main-line').textContent)));
  await tap(page, '.main[data-act="courses"]');
  await look('courses');
  for (const id of [1, 2, 3, 4, 7, 13]) check(page.where, `course ${id} can be reached`, await centre(page, `.course[data-id="${id}"]`).then((r) => r && r.left >= 0 && r.top >= 0 && r.right <= (PHONES[name]?.width ?? 1e4) && r.bottom <= (PHONES[name]?.height ?? 1e4) + 1));
  await tap(page, '.to-settings');
  await look('settings');
  await page.evaluate(() => document.querySelector('.sheet [data-act="close"]').scrollIntoView());
  await tap(page, '.sheet [data-act="close"]');
  await tap(page, '.to-board');
  await look('board');
  await tap(page, '.board [data-act="close"]');
  await start(page);
  await page.evaluate(() => { game.ui.toast('Close call', 'near'); });
  await look('game');
  await tap(page, '.touch [data-control="pause"]');
  await look('pause');
  await tap(page, '.pause [data-act="layout"]');
  await look('editor');
  await tap(page, '.editor [data-act="cancel"]');
  await page.evaluate((result) => { game.state.mode = 'results'; game.ui.showResults({ ...result, course: game.state.level.course }); }, RESULT);
  await look('results');
  await tap(page, '.actions [data-act="to-courses"]');
  check(page.where, 'results lead back to the courses', await until(page, () => game.state.mode === 'menu'));
  await start(page, 4);
  await look('endless');
  await close(page);
}

const aimOf = (page) => page.evaluate(() => ({ yaw: game.chase.yaw, pitch: game.chase.pitch }));
const held = (page) => page.evaluate(() => ({ ...game.ui.touch.state, run: { ...game.state.run.held } }));

async function controls(name) {
  const page = await open(name, { settings: { touchAssist: 0 } }), { where } = page;
  await start(page);

  const overlaps = await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.touch [data-control], .hud [data-control], .hud .clock-main')].filter((n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    const boxes = nodes.map((n) => [n.dataset.control ?? 'clock', n.getBoundingClientRect()]), bad = [];
    boxes.forEach(([a, p], i) => boxes.slice(i + 1).forEach(([b, q]) => {
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) bad.push(`${a} and ${b}`);
    }));
    return { bad, count: boxes.length };
  });
  check(where, 'controls do not overlap', !overlaps.bad.length && overlaps.count >= 9, overlaps);

  for (const side of ['left', 'right']) {
    const before = await aimOf(page), finger = await press(page, `.touch [data-control="${side}"]`);
    await wait(80);
    let now = await held(page);
    check(where, `holding the ${side} button fires the ${side} hook`, now[side] && now.run[side], now);
    await finger.move(side === 'left' ? 60 : -60, -20);
    await wait(50);
    now = await held(page);
    const after = await aimOf(page);
    check(where, `dragging on the ${side} button aims and keeps the hook`, now[side] && Math.abs(after.yaw - before.yaw) > 0.1, { before, after });
    await finger.end();
    await wait(60);
    now = await held(page);
    check(where, `lifting lets the ${side} hook go`, !now[side] && !now.run[side], now);
  }

  await page.evaluate(() => game.restart());
  await wait(100);
  const open0 = await page.evaluate(() => ({ x: innerWidth * 0.52, y: innerHeight * 0.45 })), a = await aimOf(page);
  let finger = await page.touchscreen.touchStart(open0.x, open0.y);
  await drag(finger, open0, 80, -40, 6);
  await finger.end();
  const b = await aimOf(page);
  check(where, 'a drag to the right and up looks right and up', b.yaw < a.yaw - 0.1 && b.pitch > a.pitch + 0.05, { a, b });

  const stick = await press(page, '.touch [data-control="stick"]');
  await stick.move(0, -45);
  let now = await held(page);
  check(where, 'stick up steers forward', now.moveZ > 0.7 && Math.abs(now.moveX) < 0.3, now);
  await stick.move(45, 0);
  now = await held(page);
  check(where, 'stick right steers right', now.moveX > 0.7 && Math.abs(now.moveZ) < 0.3, now);
  const left = await press(page, '.touch [data-control="left"]'), right = await press(page, '.touch [data-control="right"]');
  await wait(60);
  now = await held(page);
  check(where, 'stick and both hooks work together', now.left && now.right && now.moveX > 0.7, now);
  await stick.end(); await left.end(); await right.end();
  await wait(60);
  now = await held(page);
  check(where, 'lifting every finger clears the input', !now.left && !now.right && !now.moveX && !now.moveZ, now);

  await page.evaluate(() => { game.restart(); });
  await wait(400);
  const y = await page.evaluate(() => { const f = game.state.run.flight; f.reset(f.position.clone().setY(f.position.y + 60)); return game.state.run.charges; });
  finger = await press(page, '.touch [data-control="burst"]');
  await wait(80);
  await finger.end();
  check(where, 'burst spends a charge', y - await page.evaluate(() => game.state.run.charges) === 1);

  finger = await press(page, '.touch [data-control="left"]');
  const second = await press(page, '.touch [data-control="pause"]');
  await second.end();
  await wait(150);
  check(where, 'the pause button pauses', await mode(page) === 'paused');
  check(where, 'pausing drops a held hook', !(await held(page)).left);
  await finger.end();
  await wait(300);
  await tap(page, '.pause [data-act="resume"]');
  await wait(200);
  check(where, 'resume returns to flight', await mode(page) === 'playing');
  check(where, 'touch never grabs the mouse pointer', await page.evaluate(() => !document.pointerLockElement));

  await page.evaluate(() => { game.state.run.state = 'running'; for (const t = performance.now(); performance.now() - t < 1200;); });
  check(where, 'coming back after a gap finds the game paused', await until(page, () => game.state.mode === 'paused'));
  await tap(page, '.pause [data-act="resume"]');
  await wait(200);

  await page.evaluate(() => { game.state.run.time = 9; });
  finger = await press(page, '.touch [data-control="restart"]');
  await finger.move(-140, 120);
  await finger.end();
  check(where, 'sliding off restart cancels it', await page.evaluate(() => game.state.run.time >= 9));
  await tap(page, '.touch [data-control="restart"]');
  check(where, 'restart starts over', await page.evaluate(() => game.state.run.time < 5));
  await page.evaluate(() => { game.state.run.state = 'running'; game.state.run.s = 90; });
  const falls = await page.evaluate(() => game.state.run.falls);
  await tap(page, '.touch [data-control="gate"]');
  await wait(80);
  check(where, 'last gate sends you back', await page.evaluate(() => game.state.run.falls) === falls + 1);

  if (!android) {
    await page.mouse.move(300, 200);
    await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true })));
    check(where, 'a mouse click hides the touch controls', !(await centre(page, '.touch [data-control="left"]')));
  }
  await close(page);
}

const rects = (page, root) => page.evaluate((r) => Object.fromEntries([...document.querySelectorAll(`${r} [data-control]`)].filter((n) => n.checkVisibility({ visibilityProperty: true })).map((n) => {
  const b = n.getBoundingClientRect();
  return [n.dataset.control, { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width, left: b.left, right: b.right, top: b.top, bottom: b.bottom }];
})), root);
const near = (a, b, by = 2) => Boolean(a && b) && Math.abs(a.x - b.x) <= by && Math.abs(a.y - b.y) <= by;

async function editor(name) {
  const page = await open(name, { settings: { touchAssist: 0 } }), { where } = page, { insets = {}, width, height } = PHONES[name] ?? {};
  await start(page);
  const original = await rects(page, '.touch');
  const enter = async () => {
    if (await mode(page) === 'playing') { await tap(page, '.touch [data-control="pause"]'); await wait(350); }
    await tap(page, '.pause [data-act="layout"]');
    await wait(350);
  };
  const leave = async (act) => { await tap(page, `.editor [data-act="${act}"]`); await wait(350); await tap(page, '.pause [data-act="resume"]'); await wait(300); };
  const slide = (input, value) => page.evaluate((n, v) => { const i = document.querySelector(`.editor input[name="${n}"]`); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, input, value);

  await enter();
  let edit = await rects(page, '.editor');
  check(where, 'the editor shows controls where the game does', ['left', 'right', 'stick', 'burst', 'pause'].every((id) => near(edit[id], original[id])), { edit: edit.burst, game: original.burst });
  check(where, 'the editor shows the readouts', Boolean(edit.flow && edit.speed));

  let finger = await press(page, '.editor [data-control="burst"]');
  await finger.move(-70, -30, 10);
  await finger.end();
  await wait(80);
  edit = await rects(page, '.editor');
  check(where, 'a drag moves a control with the finger', near(edit.burst, { x: original.burst.x - 70, y: original.burst.y - 30 }, 9), { from: original.burst, to: edit.burst });
  check(where, 'the moved control is selected', await page.evaluate(() => document.querySelector('.editor .is-selected')?.dataset.control === 'burst'));
  const moved = edit.burst;
  await slide('size', 1.5);
  edit = await rects(page, '.editor');
  check(where, 'the size slider resizes', Math.abs(edit.burst.w / moved.w - 1.5) < 0.06, { was: moved.w, is: edit.burst.w });

  const grip = await press(page, '.editor .is-selected .grip');
  await grip.move(-14, -14);
  await grip.end();
  const gripped = await rects(page, '.editor');
  check(where, 'the corner grip resizes', gripped.burst.w < edit.burst.w - 6, { was: edit.burst.w, is: gripped.burst.w });

  const r = gripped.right, one = await page.touchscreen.touchStart(r.x - 14, r.y), two = await page.touchscreen.touchStart(r.x + 14, r.y);
  for (let i = 1; i <= 8; i++) { await one.move(r.x - 14 - i * 2, r.y); await two.move(r.x + 14 + i * 2, r.y); await wait(12); }
  await one.end(); await two.end();
  const pinched = await rects(page, '.editor');
  check(where, 'a pinch resizes', pinched.right.w > r.w * 1.2, { was: r.w, is: pinched.right.w });

  finger = await press(page, '.editor [data-control="left"]');
  await finger.move(-400, 400, 10);
  await finger.end();
  const cornered = (await rects(page, '.editor')).left;
  check(where, 'a control cannot leave the safe area', android || (cornered.left >= (insets.left ?? 0) - 1 && cornered.bottom <= height - (insets.bottom ?? 0) + 1), cornered);

  await tap(page, '.editor [data-control="stick"]');
  await tap(page, '.editor [data-act="toggle"]');
  await tap(page, '.editor [data-control="left"]');
  check(where, 'a hook cannot be hidden', await page.evaluate(() => { const b = document.querySelector('.editor [data-act="toggle"]'); return b.disabled || b.hidden || !b.checkVisibility(); }));
  await slide('opacity', 0.35);
  await shot(page, 'editor-changed');
  const saved = await rects(page, '.editor');
  await leave('save');
  let live = await rects(page, '.touch');
  check(where, 'Done applies the layout', near(live.burst, saved.burst) && Math.abs(live.right.w - saved.right.w) < 2 && !live.stick, { live: live.burst, saved: saved.burst, stick: live.stick });

  await page.evaluate(() => { const f = game.state.run.flight; f.reset(f.position.clone().setY(f.position.y + 90)); game.state.run.charges = 2; });
  await page.touchscreen.tap(live.burst.x, live.burst.y);
  await wait(80);
  check(where, 'the moved button works in its new place', await page.evaluate(() => game.state.run.charges) === 1);
  await wait(450);
  await page.touchscreen.tap(original.burst.x + 24, original.burst.y + 24);
  await wait(80);
  const ghost = Math.hypot(original.burst.x + 24 - live.burst.x, original.burst.y + 24 - live.burst.y) > live.burst.w * 0.7;
  if (ghost) check(where, 'the old place no longer fires', await page.evaluate(() => game.state.run.charges) === 1);

  await reload(page);
  await start(page);
  live = await rects(page, '.touch');
  check(where, 'the layout survives a reload', near(live.burst, saved.burst) && !live.stick, { live: live.burst, saved: saved.burst });
  await shot(page, 'game-custom');

  if (!android) {
    await page.setViewport({ width: height, height: width, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await wait(500);
    const turned = await rects(page, '.touch');
    check(where, 'the other orientation keeps its own layout', Boolean(turned.stick) && ['left', 'right', 'burst', 'pause'].every((id) => turned[id].left >= 0 && turned[id].right <= height + 1 && turned[id].bottom <= width + 1), turned);
    await page.setViewport({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await wait(500);
  }

  await enter();
  finger = await press(page, '.editor [data-control="burst"]');
  await finger.move(-60, 0);
  await finger.end();
  await leave('cancel');
  check(where, 'Cancel keeps the saved layout', near((await rects(page, '.touch')).burst, saved.burst));

  await enter();
  for (const preset of ['stick', 'lefty', 'standard']) {
    await tap(page, `.editor [data-preset="${preset}"]`);
    await wait(60);
    const now = await rects(page, '.editor');
    if (preset === 'lefty') check(where, 'Left-handed puts the stick on the right', now.stick.x > now.pause.x / 2 && now.burst.x < now.stick.x, now);
    if (preset === 'stick') check(where, 'Stick low puts the stick under the left hook', now.stick.y > now.left.y, now);
  }
  await tap(page, '.editor [data-act="reset"]');
  await leave('save');
  live = await rects(page, '.touch');
  check(where, 'Reset brings the first layout back', near(live.burst, original.burst) && near(live.stick, original.stick) && Math.abs(live.right.w - original.right.w) < 2, { live: live.burst, original: original.burst });
  await close(page);
}

// The bot decides, two thumbs act: all input reaches the game as touches, no faster than a hand moves.
const FLICK = 1100, LAND = 90;
async function fly(name) {
  const page = await open(name), { where } = page;
  await start(page);
  await page.evaluate(async () => {
    const { Pilot } = await import('/src/game/pilot.js');
    const bot = new Pilot(game.state.run, { skill: 0.55, seed: 3 });
    let clock = game.state.run.clock;
    window.thumb = () => {
      const { run } = game.state, dt = Math.max(0, run.clock - clock);
      clock = run.clock;
      for (let t = dt; t > 0; t -= 1 / 120) { bot.yaw = game.chase.yaw; bot.pitch = game.chase.pitch; bot.step(Math.min(t, 1 / 120)); }
      const next = bot.goal && bot.side ? bot.goal : run.level.lanterns.find((l) => l.s > run.s + 9 && run.clock - (run.used.get(l) ?? -9) > 1.4);
      let yaw = 0, pitch = 0;
      if (next) {
        const d = run.level.lanternAt(next, run.clock).clone().sub(game.chase.eye);
        yaw = Math.atan2(-d.x, -d.z) - game.chase.yaw;
        yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) - game.chase.pitch;
      }
      return { yaw, pitch, side: bot.input.left ? 'left' : bot.input.right ? 'right' : null, burst: bot.input.burst, mode: game.state.mode, s: run.s, time: run.time, falls: run.falls, gates: run.splits.length, state: run.state };
    };
  });
  // Learn how far a drag turns the view, the way a player does.
  const mid = await page.evaluate(() => ({ x: innerWidth * 0.55, y: innerHeight * 0.42, w: innerWidth, h: innerHeight }));
  const spots = { left: await centre(page, '.touch [data-control="left"]'), right: await centre(page, '.touch [data-control="right"]'), burst: await centre(page, '.touch [data-control="burst"]') };
  const a = await aimOf(page), probe = await page.touchscreen.touchStart(mid.x, mid.y);
  await drag(probe, mid, 50, 0, 5);
  await probe.end();
  const perPixel = (a.yaw - (await aimOf(page)).yaw) / 50;
  check(where, 'a drag turns the view', perPixel > 0.001, perPixel);
  if (!(perPixel > 0.001)) return close(page);

  let look = null, at = null, hook = null, side = null, last = Date.now(), rest = 0, now, shots = 0;
  const began = Date.now();
  while (Date.now() - began < 100000) {
    now = await page.evaluate(() => thumb());
    if (now.mode !== 'playing') break;
    const t = Date.now(), dt = Math.min(0.1, (t - last) / 1000);
    last = t;
    if (now.side !== side) {
      if (hook) { await hook.end(); hook = null; }
      if (now.side) hook = await page.touchscreen.touchStart(spots[now.side].x, spots[now.side].y);
      side = now.side;
    }
    if (now.burst) await page.touchscreen.tap(spots.burst.x, spots.burst.y);
    const want = { x: -now.yaw / perPixel, y: -now.pitch / perPixel }, size = Math.hypot(want.x, want.y);
    if (size < 4) continue;
    if (!look) {
      if (t < rest) continue;
      at = { x: mid.x, y: mid.y };
      look = await page.touchscreen.touchStart(at.x, at.y);
      continue;
    }
    const k = Math.min(0.5, FLICK * dt / size);
    at.x += want.x * k;
    at.y += want.y * k;
    if (at.x < 60 || at.x > mid.w - 60 || at.y < 30 || at.y > mid.h - 30) { await look.end(); look = null; rest = t + LAND; continue; }
    await look.move(at.x, at.y);
    if (out && shots < 3 && now.s > 150 + shots * 220) await shot(page, `fly-${++shots}`);
  }
  await look?.end();
  await hook?.end();
  check(where, 'two thumbs finish First Light', now.state === 'finished', now);
  console.log(`${where}: First Light by touch, ${now.time.toFixed(1)} s, ${now.falls} falls, ${now.gates} gates`);
  await close(page);
}

if (android) {
  const port = 9344, at = new URL(url);
  adb('reverse', `tcp:${at.port}`, `tcp:${at.port}`);
  // A phone with cloned apps runs a second Chrome. The one that started later has its process number in the name of its door.
  const pid = adb('shell', 'ps -A -o USER,PID,NAME').match(/u0_\S+\s+(\d+)\s+com\.android\.chrome\s/)?.[1], own = `chrome_devtools_remote_${pid}`;
  adb('forward', `tcp:${port}`, `localabstract:${process.env.CHROME_SOCKET ?? (adb('shell', 'cat /proc/net/unix').includes(own) ? own : 'chrome_devtools_remote')}`);
  adb('shell', 'am', 'start', '-a', 'android.intent.action.VIEW', '-d', url, 'com.android.chrome');
  await wait(3000);
  // Attach to the game's own tab only. The other tabs belong to whoever owns the phone.
  browser = await puppeteer.connect({ browserURL: `http://127.0.0.1:${port}`, defaultViewport: null, targetFilter: (t) => t.type() !== 'page' || t.url().startsWith(url) });
}

const run = async (job, name) => {
  try { await job(name); } catch (e) { check(name, `${job.name} ran to the end`, false, e.message.split('\n')[0]); }
};
try {
  if (android) for (const job of [screens, controls, editor, fly]) { if (wants(job.name)) await run(job, 'android'); }
  else {
    const todo = [[controls, ['phone', 'tall']], [editor, ['phone', 'tall']], [screens, Object.keys(PHONES)]].flatMap(([job, names]) => (wants(job.name) ? names.map((name) => [job, name]) : []));
    await Promise.all(Array.from({ length: jobs }, async () => { while (todo.length) await run(...todo.shift()); }));
    if (wants('fly')) await run(fly, 'phone');
  }
} finally {
  if (android) { await (await front()).close(); await browser.disconnect(); }
}
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
