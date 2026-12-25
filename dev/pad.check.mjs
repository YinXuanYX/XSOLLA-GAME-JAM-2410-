// Drives the real game in Chrome with a pretend gamepad injected into navigator.getGamepads:
// title, settings, course select, flight, pause, results, profile, custom lobby, non-standard notice,
// and key rebinding + flying with the rebound key.
// Start Vite first: NO_HMR=1 npx vite --port 3198 --strictPort
// Run: node dev/pad.check.mjs [--out <dir>]   (URL=http://localhost:3198 by default)
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const outAt = args.indexOf('--out');
const out = outAt < 0 ? null : args[outAt + 1];
if (out) mkdirSync(out, { recursive: true });

const base = process.env.URL || 'http://localhost:3198';
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find(existsSync);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let passes = 0, failures = 0;
const check = (name, ok, detail) => {
  if (ok) passes++;
  else {
    failures++;
    console.log(`FAIL ${name}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`);
  }
};

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  args: ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
});

const page = await browser.newPage();
page.on('pageerror', (e) => check('no page errors', false, e.message));

// Inject pretend gamepad harness before page scripts run.
await page.evaluateOnNewDocument(() => {
  if (!localStorage.getItem('soar.v5')) {
    localStorage.setItem('soar.v5', JSON.stringify({ settings: { quality: 'low', master: 0 } }));
  }
  const slots = [null, null, null, null];
  const rumbles = [];
  const make = (index, id, mapping = 'standard') => ({
    index,
    id,
    mapping,
    connected: true,
    timestamp: performance.now(),
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    vibrationActuator: {
      type: 'dual-rumble',
      playEffect(type, params) {
        rumbles.push({ index, type, ...params });
        return Promise.resolve('complete');
      },
    },
  });
  Object.defineProperty(navigator, 'getGamepads', {
    configurable: true,
    value: () => slots.slice(),
  });
  window.__pad = {
    slots,
    rumbles,
    connect(index = 0, id = 'Xbox Wireless Controller (STANDARD GAMEPAD)', mapping = 'standard') {
      const gp = make(index, id, mapping);
      slots[index] = gp;
      const ev = new Event('gamepadconnected');
      ev.gamepad = gp;
      window.dispatchEvent(ev);
      return gp;
    },
    disconnect(index = 0) {
      const gp = slots[index];
      if (!gp) return;
      gp.connected = false;
      slots[index] = null;
      const ev = new Event('gamepaddisconnected');
      ev.gamepad = gp;
      window.dispatchEvent(ev);
    },
    btn(index, b, value = 1) {
      const gp = slots[index];
      if (!gp) return;
      gp.buttons[b].pressed = value > 0;
      gp.buttons[b].value = value;
      gp.timestamp = performance.now();
    },
    axis(index, a, value = 0) {
      const gp = slots[index];
      if (!gp) return;
      gp.axes[a] = value;
      gp.timestamp = performance.now();
    },
    clearRumbles() { rumbles.length = 0; },
  };
});

await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
await page.goto(`${base}/`, { waitUntil: 'load' });
await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
await wait(250);

const frames = (n = 2) => page.evaluate((count) => new Promise((done) => {
  let i = 0;
  const tick = () => (++i >= count ? done() : requestAnimationFrame(tick));
  requestAnimationFrame(tick);
}), n);
const tapBtn = async (b, index = 0) => {
  await page.evaluate((idx, btn) => window.__pad.btn(idx, btn, 1), index, b);
  await frames(3);
  await page.evaluate((idx, btn) => window.__pad.btn(idx, btn, 0), index, b);
  await frames(3);
};
const uiState = () => page.evaluate(() => {
  const root = document.querySelector('.soar-ui'), act = document.activeElement;
  return {
    input: root.dataset.input,
    pad: root.dataset.pad ?? null,
    style: root.dataset.padStyle ?? null,
    screen: root.dataset.screen,
    view: root.querySelector('.menu').dataset.view,
    sheet: root.querySelector('.sheet.on')?.getAttribute('aria-label') ?? null,
    mode: game.state.mode,
    focus: act?.dataset?.act ?? act?.dataset?.tab ?? act?.dataset?.bind ?? act?.className ?? '',
  };
});

// 1. No pad connected yet: mouse mode, controller rows hidden.
check('starts in mouse mode without pad settings', await page.evaluate(() => {
  const root = document.querySelector('.soar-ui');
  return root.dataset.input === 'mouse' && !root.dataset.pad;
}));

// Connect Xbox pad -> controller settings become available; stick push wakes pad mode.
await page.evaluate(() => window.__pad.connect(0, 'Xbox Wireless Controller (STANDARD GAMEPAD)'));
await wait(100);
check('connecting pad marks data-pad without switching away from mouse yet', (await uiState()).pad === 'on' && (await uiState()).input === 'mouse', await uiState());

await page.evaluate(() => window.__pad.axis(0, 1, 0.85));
await wait(120);
await page.evaluate(() => window.__pad.axis(0, 1, 0));
await wait(100);
check('stick push past half switches to pad and moves title focus', (await uiState()).input === 'pad' && (await uiState()).focus === 'ranked', await uiState());

// Real mouse movement switches back to mouse; pad button switches back to pad.
await page.mouse.move(100, 100);
await page.mouse.move(160, 140);
await wait(100);
check('real mouse movement switches back to mouse', (await uiState()).input === 'mouse', await uiState());
await tapBtn(12); // D-pad Up -> back to Play + pad mode
check('D-pad switches back to pad and focuses Play', (await uiState()).input === 'pad' && (await uiState()).focus === 'courses', await uiState());

// 2. Settings with pad (Xbox + PlayStation switch).
await tapBtn(12); // Up wraps to Settings on title
check('D-pad reaches Settings on title', (await uiState()).focus === 'settings', await uiState());
await tapBtn(0); // A -> Enter -> opens Settings
check('A opens Settings', (await uiState()).sheet === 'Settings', await uiState());
await tapBtn(5); // RB -> KeyE -> HUD tab
await tapBtn(5); // and on to Controls
check('RB turns to Controls tab with controller settings visible', await page.evaluate(() => {
  const tab = document.querySelector('.settings [role="tab"][aria-selected="true"]')?.dataset.tab;
  const speed = document.querySelector('.settings [data-key="padSensitivity"]');
  const keys = document.querySelector('.settings .bind-slot');
  return tab === 'controls' && speed.checkVisibility({ visibilityProperty: true }) && !keys.checkVisibility({ visibilityProperty: true });
}));

// Adjust Stick look speed slider with D-pad Right.
const beforeSens = await page.evaluate(() => game.save.settings.padSensitivity);
await tapBtn(15); // D-pad Right -> increases slider
const afterSens = await page.evaluate(() => game.save.settings.padSensitivity);
check('D-pad Right adjusts Stick look speed', afterSens > beforeSens, { beforeSens, afterSens });

// Second pad (PlayStation DualSense) takes over when used and switches art style.
await page.evaluate(() => window.__pad.connect(1, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'));
await tapBtn(14, 1); // D-pad Left on PS pad -> takes over + switches to PS glyphs
check('second pad (PlayStation) takes over and sets data-pad-style=ps', (await uiState()).style === 'ps' && await page.evaluate(() => game.pad.activeIndex === 1), await uiState());

// B closes Settings without also acting on the Title screen beneath it.
await page.evaluate(() => window.__pad.btn(1, 1, 1));
await wait(220); // hold B intentionally across the transition
await page.evaluate(() => window.__pad.btn(1, 1, 0));
await wait(120);
check('holding B closes Settings and does not act on Title', (await uiState()).sheet === null && (await uiState()).view === 'title', await uiState());

// Switch back to Xbox pad (slot 0) and disconnect PS pad.
await tapBtn(13, 0); // D-pad Down on Xbox -> Play
await page.evaluate(() => window.__pad.disconnect(1));
await wait(80);
check('switching back to Xbox pad restores style=xbox', (await uiState()).style === 'xbox', await uiState());

// 3. Profile with pad.
// Title entries order: Play(0), Ranked(1), Custom lobby(2), Profile(3), Shop(4), Settings(5).
await page.evaluate(() => document.querySelector('.main[data-act="profile"]').focus());
await wait(60);
await tapBtn(0); // A -> Profile
await wait(300);
check('A opens Profile with pad', (await uiState()).view === 'profile', await uiState());
check('Profile turn prompt shows LB/RB pad icons', await page.evaluate(() => {
  const icons = [...document.querySelectorAll('.room-turn .p-icon')].filter((n) => n.checkVisibility({ visibilityProperty: true }));
  return icons.length === 2;
}));
const headBefore = await page.evaluate(() => game.avatar.heading.x);
await tapBtn(4); // LB -> Q turns courier
await frames(8);
const headAfter = await page.evaluate(() => game.avatar.heading.x);
check('LB turns courier in Profile', Math.abs(headAfter - headBefore) > 0.05, { headBefore, headAfter });
await tapBtn(1); // B -> back to Title
await wait(200);
check('B leaves Profile back to Title', (await uiState()).view === 'title', await uiState());

// 4. Custom lobby with pad.
await tapBtn(12); // Up from Profile -> Custom lobby
check('D-pad focuses Custom lobby', (await uiState()).focus === 'race-open', await uiState());
await tapBtn(0); // A -> opens Custom lobby (race-home)
await wait(350);
check('A opens Custom lobby home', (await uiState()).view === 'race', await uiState());
await tapBtn(0); // A on Create -> creates room and enters lobby
await page.waitForFunction(() => document.querySelector('.soar-ui').dataset.screen === 'lobby', { timeout: 15000 }).then(() => check('A creates a custom lobby', true), () => check('A creates a custom lobby', false, 'timeout'));
await wait(250);
const lobbyInfo = await page.evaluate(() => {
  const leave = document.querySelector('.lobby [data-act="race-leave"] .p-b');
  const goIcon = document.querySelector('.lobby [data-act="race-go"] .p-x');
  const goText = document.querySelector('.lobby [data-act="race-go"] > span')?.textContent;
  return { leaveVis: Boolean(leave?.checkVisibility({ visibilityProperty: true })), hasGoIcon: Boolean(goIcon), goText };
});
check('custom lobby shows pad icons for Leave and Start', lobbyInfo.leaveVis && lobbyInfo.hasGoIcon && /Start|Ready/.test(lobbyInfo.goText ?? ''), lobbyInfo);
await tapBtn(15); // D-pad Right moves to next map card
await tapBtn(0);  // A votes for map
const voted = await page.waitForFunction(() => Boolean(document.querySelector('.lobby .map.is-mine')), { timeout: 4000 }).then(() => true, () => false);
check('pad votes for a map in custom lobby', voted);
await tapBtn(1); // B asks to leave
await tapBtn(1); // B confirms leave
await wait(350);
check('B twice leaves custom lobby cleanly', (await uiState()).screen === 'menu', await uiState());
// If still in race-home, press B once more to reach Title.
if ((await uiState()).view !== 'title') {
  await tapBtn(1);
  await wait(250);
}
check('back on Title after custom lobby', (await uiState()).view === 'title', await uiState());

// 5. Course select & flight with pad.
await page.evaluate(() => document.querySelector('.main[data-act="courses"]').focus());
await tapBtn(0); // A -> Courses
await wait(300);
check('A opens course select with pad legend visible', (await uiState()).view === 'courses' && await page.evaluate(() => {
  const icons = [...document.querySelectorAll('.menu .foot .p-icon')].filter((n) => n.checkVisibility({ visibilityProperty: true }));
  return icons.length >= 6 && document.querySelector('.menu .foot .p-lt') && document.querySelector('.menu .foot .p-rt');
}));

await tapBtn(0); // A -> fly First Light
await page.waitForFunction(() => game.state.mode === 'playing', { timeout: 20000 });
await wait(350);
check('flight starts in pad mode with no pointer lock and no fullscreen', await page.evaluate(() =>
  game.state.mode === 'playing' && game.ui.input === 'pad' && !document.pointerLockElement && !document.fullscreenElement));
check('in-flight hint shows red LT pad icon', await page.evaluate(() => {
  const icon = document.querySelector('.hint .p-lt');
  return Boolean(icon && icon.checkVisibility({ visibilityProperty: true }));
}));

// Pull LT past 1/3 -> hooks red lantern and rumbles.
await page.evaluate(() => { window.__pad.clearRumbles(); window.__pad.btn(0, 6, 0.7); });
await wait(350);
const hookCheck = await page.evaluate(() => ({
  active: game.state.run.flight.hooks.left.active,
  s: game.state.run.s,
  rumbles: window.__pad.rumbles.slice(),
}));
await page.evaluate(() => window.__pad.btn(0, 6, 0));
check('LT hooks the lantern and triggers vibration', hookCheck.s > 3 && hookCheck.rumbles.length > 0, hookCheck);

// Right stick looks around.
const yaw0 = await page.evaluate(() => game.chase.yaw);
await page.evaluate(() => window.__pad.axis(0, 2, 0.8));
await wait(220);
await page.evaluate(() => window.__pad.axis(0, 2, 0));
const yaw1 = await page.evaluate(() => game.chase.yaw);
check('right stick turns the camera', Math.abs(yaw1 - yaw0) > 0.2, { yaw0, yaw1 });

// A (or RB) fires burst.
await page.evaluate(() => window.__pad.clearRumbles());
const charges0 = await page.evaluate(() => game.state.run.charges);
await tapBtn(5); // RB -> Burst
const burstCheck = await page.evaluate(() => ({ charges: game.state.run.charges, rumbles: window.__pad.rumbles.slice(), grounded: game.state.run.flight.grounded }));
check('RB fires Burst/leap in flight', burstCheck.charges < charges0 || burstCheck.rumbles.length > 0, { charges0, ...burstCheck });

// View restarts solo flight.
await tapBtn(8); // View -> Restart
await wait(250);
check('View restarts solo flight', await page.evaluate(() => game.state.run.s < 5 && game.state.run.time < 1));

// 6. Pause & resume with Menu, plus unplug pauses solo flight.
await tapBtn(9); // Menu -> Pause
check('Menu pauses flight', (await uiState()).mode === 'paused' && (await uiState()).screen === 'pause', await uiState());
await page.evaluate(() => window.__pad.clearRumbles());
await wait(120);
check('no vibration in pause menu', await page.evaluate(() => window.__pad.rumbles.length === 0));
await tapBtn(9); // Menu -> Resumes from pause menu!
check('Menu resumes from pause menu without re-pausing', (await uiState()).mode === 'playing' && (await uiState()).screen === 'game', await uiState());

// Unplugging the active pad in solo flight pauses the game.
await page.evaluate(() => window.__pad.disconnect(0));
await wait(180);
check('unplugging active pad in solo flight pauses the game', (await uiState()).mode === 'paused' && (await uiState()).screen === 'pause', await uiState());

// 7. Non-standard pad warning.
await page.evaluate(() => window.__pad.connect(0, 'Weird Joystick 3000', ''));
await wait(150);
check('non-standard pad shows a clear notice instead of acting randomly', await page.evaluate(() => {
  const n = document.querySelector('.pad-notice');
  return Boolean(n && !n.hidden && /does not recognize/.test(n.textContent));
}));
await page.evaluate(() => window.__pad.disconnect(0));
await wait(80);
check('unplugging non-standard pad clears the notice', await page.evaluate(() => document.querySelector('.pad-notice').hidden));

// 8. Results screen with pad.
await page.evaluate(() => {
  window.__pad.connect(0, 'Xbox Wireless Controller (STANDARD GAMEPAD)');
  game.ui.showResults({
    course: game.state.level.course, placed: null, time: 35.12, best: 37.5, isBest: true, medal: 'gold',
    nextMedal: { name: 'author', time: 34.2 }, splits: [{ time: 10, delta: -0.5 }],
    topSpeed: 88, bestFlow: 0.9, falls: 0, motes: 20, totalMotes: 40, distance: 0, nextCourseId: 2,
  });
  game.state.mode = 'results';
});
await wait(550); // past RESULTS_GUARD_MS
await tapBtn(15); // wake pad on results
check('results screen shows pad buttons for Next, Retry and Course select', await page.evaluate(() => {
  const icons = [...document.querySelectorAll('.results .actions .p-icon')].filter((n) => n.checkVisibility({ visibilityProperty: true }));
  return icons.length === 3;
}));
await tapBtn(2); // X -> KeyR -> Retry!
await page.waitForFunction(() => game.state.mode === 'playing', { timeout: 10000 });
check('X retries from results screen', (await uiState()).mode === 'playing', await uiState());

// 9. Rebind a key and fly with it!
await page.keyboard.press('Escape'); // switches back to mouse and pauses solo flight
await wait(180);
check('pressing Esc switches back to mouse and pauses', (await uiState()).input === 'mouse' && (await uiState()).screen === 'pause', await uiState());
await page.evaluate(() => window.__pad.disconnect(0));
await wait(80);

await page.click('.pause [data-act="settings"]');
await wait(150);
await page.click('.settings [data-tab="keys"]');
await wait(150);
check('the Keys tab is there in mouse mode', await page.evaluate(() =>
  document.querySelectorAll('.settings .row-bind').length === 11 && document.querySelector('.settings .row-bind').checkVisibility({ visibilityProperty: true })));

// Rebind Left hook slot 1 -> KeyT (reserved, must refuse), then Escape (cancel), then KeyJ (move/bind), then clear slot 0 so Left hook is KeyJ alone!
await page.click('.bind-slot[data-bind="left"][data-slot="1"]');
await page.keyboard.press('KeyT');
await wait(60);
check('reserved key T is refused with explanation', await page.evaluate(() => /chat/.test(document.querySelector('.binds-note').textContent)));
await page.keyboard.press('Escape');
await wait(60);
check('Escape cancels listening without changing slot', await page.evaluate(() =>
  !document.querySelector('.bind-slot.is-listening') && game.save.settings.binds === null));

// Move KeyR from Restart to Left hook slot 1 -> Restart empties & note says moved.
await page.click('.bind-slot[data-bind="left"][data-slot="1"]');
await page.keyboard.press('KeyR');
await wait(80);
check('binding KeyR moves it from Restart and tells the player', await page.evaluate(() => {
  const note = document.querySelector('.binds-note').textContent;
  const rSlot = document.querySelector('.bind-slot[data-bind="restart"][data-slot="0"]').textContent.trim();
  return /Moved R from Restart/.test(note) && rSlot === '\u2014' && game.save.settings.binds.left[1] === 'KeyR';
}));

// Delete slot 0 of Left hook -> Left hook is now KeyR only, and trying to delete slot 1 is refused.
await page.click('.bind-slot[data-bind="left"][data-slot="0"]');
await page.keyboard.press('Delete');
await wait(80);
await page.click('.bind-slot[data-bind="left"][data-slot="1"]');
await page.keyboard.press('Delete');
await wait(80);
check('required action refuses deleting its last key', await page.evaluate(() => {
  const note = document.querySelector('.binds-note').textContent;
  return /at least one key/.test(note) && game.save.settings.binds.left[1] === 'KeyR';
}));

// Legend reflects the rebound Left hook key R!
check('pause legend updates to show R for Left hook', await page.evaluate(() =>
  document.querySelector('.pause .legend li:first-child kbd')?.textContent === 'R'));

// Close settings, resume, and fly using KeyR as Left hook!
await page.keyboard.press('Escape'); // close Settings
await wait(120);
await page.click('.pause [data-act="resume"]');
await wait(250);
check('in-flight hint translates LMB to rebound key R', await page.evaluate(() =>
  document.querySelector('.hint kbd')?.textContent === 'R'));

await page.keyboard.down('KeyR');
await wait(450);
const reboundFlight = await page.evaluate(() => ({
  s: game.state.run.s,
  hooked: game.state.run.flight.hooks.left.active,
  speed: game.state.run.flight.speed,
}));
await page.keyboard.up('KeyR');
check('flying with rebound Left hook key R reels into the red lantern', reboundFlight.s > 3 && reboundFlight.speed > 5, reboundFlight);

// Reset keys back to defaults.
await page.keyboard.press('Escape');
await wait(120);
await page.click('.pause [data-act="settings"]');
await wait(120);
await page.click('.settings [data-tab="keys"]');
await wait(120);
await page.click('[data-act="reset-binds"]');
await wait(80);
check('Reset keys restores LMB and Q for Left hook and R for Restart', await page.evaluate(() => {
  const b = game.save.settings.binds;
  return b === null && document.querySelector('.pause .legend li:first-child .mouse-left') !== null;
}));

await browser.close();
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
