// Plays the Profile screen, the leaderboard and the line under a run the way a person does and checks what they would see.
// NO_HMR=1 npx vite --port 3133 --strictPort, then: node dev/account.check.mjs [profile] [board] [results] [touch] [tidy] [real]
// No group means all but `real`. `tidy:portrait` checks one screen size. One browser runs all of it, four pages at a time.
// `real` needs the graphics card: two people fly First Light in the game itself and meet on its leaderboard.
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2), at = args.indexOf('--out'), out = at < 0 ? null : args.splice(at, 2)[1];
const base = process.env.URL || 'http://localhost:3133';
const chrome = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
if (out) mkdirSync(out, { recursive: true });

const SIZES = {
  '720p': [1280, 720], desk: [1600, 900], wide: [2560, 1080],
  landscape: [844, 390, { left: 47, right: 47, bottom: 21, top: 0 }], short: [667, 320, {}], tiny: [568, 320, {}], bars: [806, 271, {}],
  portrait: [390, 844, { left: 0, right: 0, bottom: 34, top: 47 }], small: [360, 616, {}], tabletTall: [820, 1180, {}], tablet: [1180, 820, {}],
};
const PHONES = Object.keys(SIZES).filter((name) => SIZES[name][2]);

let passes = 0, failures = 0;
const check = (name, ok, detail) => { if (ok) passes++; else { failures++; console.log(`FAIL ${name}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`); } };

const real = args.includes('real');
const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--mute-audio', ...(real ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] : [])] });

// A page in a window of its own, because a browser stops drawing a tab that is not in front.
class Player {
  static async make() {
    const player = new Player(), context = await browser.createBrowserContext();
    player.page = await context.newPage();
    player.cdp = await player.page.createCDPSession();
    player.page.on('pageerror', (e) => check('no page errors', false, e.message));
    return player;
  }

  async open(query, size = '720p') {
    const [width, height, insets] = SIZES[size], touch = Boolean(insets);
    this.insets = insets ?? {};
    this.touch = touch;
    await this.page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
    await this.cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: this.insets });
    await this.page.goto(`${base}/dev/ui.html?${query}${touch ? '&input=touch' : ''}`, { waitUntil: 'load' });
    await this.page.evaluate(() => document.fonts.ready);
    await wait(420);
  }

  see(fn, ...rest) { return this.page.evaluate(fn, ...rest); }
  async press(...keys) { for (const key of keys) await this.page.keyboard.press(key); await wait(50); }
  async type(text) { await this.page.keyboard.type(text); }
  async click(selector) { await this.page.click(selector); await wait(50); }
  async tap(selector) {
    const spot = await this.see((s) => { const n = [...document.querySelectorAll(s)].find((m) => m.checkVisibility({ visibilityProperty: true })); if (!n) return null; n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, selector);
    if (!spot) return check(`${selector} is there to tap`, false);
    await this.page.touchscreen.tap(spot.x, spot.y);
    await wait(80);
  }
  text(selector) { return this.see((s) => { const n = document.querySelector(s); return n?.checkVisibility({ visibilityProperty: true }) ? n.innerText.replace(/\s+/g, ' ').trim() : null; }, selector); }
  texts(selector) { return this.see((s) => [...document.querySelectorAll(s)].filter((n) => n.checkVisibility({ visibilityProperty: true })).map((n) => n.innerText.replace(/\s+/g, ' ').trim()), selector); }
  shown(selector) { return this.see((s) => Boolean(document.querySelector(s)?.checkVisibility({ visibilityProperty: true, opacityProperty: true })), selector); }
  view() { return this.see(() => document.querySelector('.menu').dataset.view); }
  sheet() { return this.see(() => document.querySelector('.sheet.on')?.getAttribute('aria-label') ?? null); }
  focus() { return this.see(() => { const n = document.activeElement; return { act: n.dataset.act ?? n.name ?? n.className, wear: n.dataset.wear, board: n.dataset.board, tab: n.dataset.tab, id: n.dataset.id, marked: Boolean(n.closest('.is-focus')), shown: n.checkVisibility({ visibilityProperty: true }) }; }); }
  me() { return this.see(() => ({ name: preview.profile.name, color: preview.profile.color, look: preview.profile.look })); }
  calls(name) { return this.see((n) => preview.account.calls.filter(([c]) => c === n).map(([, what]) => what ?? null), name); }
  reports(action) { return this.see((a) => preview.log.filter(([name, act]) => name === 'onProfile' && act === a).map(([, , data]) => data ?? null), action); }
  async shot(name) { if (out) await this.page.screenshot({ path: join(out, `${name}.png`) }); }

  // Walks everywhere the arrow keys lead from here and returns what is on the screen that they never get to.
  walk(scope) {
    return this.see((inside) => {
      const name = (n) => [n.dataset.act ?? n.name ?? n.className, n.dataset.wear ?? n.dataset.board ?? n.dataset.tab ?? n.dataset.step ?? ''].join(' ').trim(), seen = new Set([document.activeElement]), lost = [];
      for (const from of seen) for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
        from.focus();
        for (let i = 0; i < 90 && document.activeElement === from; i++) {
          const before = from.scrollTop;
          from.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
          if (from.scrollTop === before) break;
        }
        const now = document.activeElement;
        if (!now.checkVisibility({ visibilityProperty: true }) || !now.closest('.is-focus')) lost.push(`${code} from ${name(from)}`); else seen.add(now);
      }
      const all = [...document.querySelectorAll(inside)].filter((n) => n.checkVisibility({ visibilityProperty: true }) && n.getClientRects().length);
      return { count: all.length, lost, missed: all.filter((n) => !seen.has(n)).map(name) };
    }, scope);
  }

  // Every visible word sits inside the safe area and clear of all others, and every button takes a finger.
  audit() {
    return this.see(({ left = 0, right = 0, top = 0, bottom = 0 }, touch) => {
      const bad = [], leaves = [], root = document.querySelector('.soar-ui'), shown = (n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      const scroller = (n) => { for (let p = n; p && p !== root; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p; };
      const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const text = walk.currentNode.textContent.trim(), node = walk.currentNode.parentElement;
        if (!text || !shown(node) || node.closest('.veil, svg')) continue;
        const range = document.createRange();
        range.selectNodeContents(walk.currentNode);
        const list = scroller(node), box = list?.getBoundingClientRect(), mine = node.closest('.is-me'), own = mine ?? list?.querySelector('.is-me');
        const clip = node.getBoundingClientRect(), clips = getComputedStyle(node).overflow !== 'visible';
        for (const r of range.getClientRects()) {
          if (r.width < 1 || (box && (r.bottom > box.bottom + 1 || r.top < box.top - 1))) continue;
          // Your own row lies over the others at the edge of the list.
          if (own && !mine && list) { const o = own.getBoundingClientRect(); if (r.bottom > o.top && r.top < o.bottom) continue; }
          // A line's box is taller than its letters, most of all in huge type.
          const a = { left: clips ? Math.max(r.left, clip.left) : r.left, right: clips ? Math.min(r.right, clip.right) : r.right, top: r.top + r.height * 0.22, bottom: r.bottom - r.height * 0.16 };
          leaves.push({ text, node, box: a, height: a.bottom - a.top });
          if (a.left < left - 2 || a.right > innerWidth - right + 2 || a.top < top - 4 || a.bottom > innerHeight - bottom + 4) bad.push(`"${text}" leaves the safe area`);
        }
      }
      leaves.forEach((a, i) => leaves.slice(i + 1).forEach((b) => {
        if (a.node === b.node) return;
        const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (x > 3 && y > Math.min(a.height, b.height) * 0.4) bad.push(`"${a.text}" covers "${b.text}"`);
      }));
      const pressed = [...root.querySelectorAll('button, .field, .dresser a')].filter((b) => shown(b) && !b.closest('[inert]') && b.getClientRects().length);
      if (touch) {
        for (const b of pressed) {
          const r = b.getBoundingClientRect();
          if (r.height < 43.5 || r.width < 43.5) bad.push(`"${b.textContent.trim() || b.ariaLabel}" is only ${Math.round(r.width)} by ${Math.round(r.height)}`);
        }
        for (const k of root.querySelectorAll('kbd')) if (shown(k)) bad.push(`shows the key ${k.textContent}`);
      }
      // Buttons may not lie on each other either, whatever is written on them.
      const spots = pressed.map((b) => [b, b.getBoundingClientRect(), scroller(b)?.getBoundingClientRect()]).filter(([, r, s]) => !s || (r.bottom <= s.bottom + 1 && r.top >= s.top - 1));
      spots.forEach(([a, p], i) => spots.slice(i + 1).forEach(([b, q]) => {
        if (a.contains(b) || b.contains(a)) return;
        if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 6 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 6) bad.push(`button "${a.textContent.trim() || a.ariaLabel}" lies on "${b.textContent.trim() || b.ariaLabel}"`);
      }));
      const room = document.querySelector('.room'), sheet = root.classList.contains('sheet-open');
      if (shown(room) && !sheet) { const r = room.getBoundingClientRect(); if (r.width < 70 || r.height < 120) bad.push(`the courier has only ${Math.round(r.width)} by ${Math.round(r.height)}`); }
      return [...new Set(bad)];
    }, this.insets, this.touch);
  }
}

async function profile(p) {
  await p.open('screen=title&all&as=guest');
  check('Profile is no longer marked Soon', !(await p.see(() => document.querySelector('.main[data-act="profile"] .main-soon'))) && (await p.see(() => document.querySelectorAll('.main-soon').length)) === 1);
  await p.press('Digit4');
  check('4 opens it, and the courier comes', await p.view() === 'profile' && (await p.reports('enter')).length === 1);
  check('the skins come first, with the focus on their tab', (await p.focus()).tab === 'skin' && (await p.focus()).marked && await p.shown('.card') && await p.shown('.pick[data-part="skin"]'), await p.focus());
  await p.press('Escape');
  check('Esc goes back to the entry it came from', await p.view() === 'title' && (await p.reports('leave')).length === 1 && (await p.focus()).act === 'profile', await p.focus());
  await p.press('Enter');
  check('Enter opens it too', await p.view() === 'profile');

  let walk = await p.walk('.dresser :is(button, input, a), .to-settings');
  check('arrows reach everything a guest has', walk.count > 25 && !walk.missed.length && !walk.lost.length, walk);
  const pick = async (part, wear) => { await p.see((a, b) => document.querySelector(`.pick[data-part="${a}"] [data-wear="${b}"]`).focus(), part, wear); await p.press('Enter'); };
  const value = (part) => p.text(`.pick[data-part="${part}"] b`), worn = (part) => p.see((a) => [...document.querySelectorAll(`.pick[data-part="${a}"] [aria-checked="true"]`)].map((n) => n.dataset.wear).join(), part);
  check('it shows what is worn by name', await value('skin') === 'Midnight' && await p.text('.who') === 'Courier Midnight The coat that started it all.', await p.text('.who'));
  check('every outfit has a card, every crest is a helmet, every scarf a cloth', await p.see(() => document.querySelectorAll('.card img[src]').length === 10 && document.querySelectorAll('.tile .face').length === 7 && document.querySelectorAll('.tile .cloth').length === 6 && document.querySelectorAll('[data-part="colour"] .tile i').length === 9));
  const before = await p.see(() => document.querySelector('.pick[data-part="crest"] .tile span').innerHTML);
  await pick('skin', 'cinder');
  check('Enter on a skin puts it on', (await p.me()).look.skin === 'cinder' && await value('skin') === 'Cinder' && await worn('skin') === 'cinder' && (await p.reports('show')).at(-1) === 'skin');
  check('and the crests are shown on that helmet', before !== await p.see(() => document.querySelector('.pick[data-part="crest"] .tile span').innerHTML));
  check('the focus stays where it was', (await p.focus()).wear === 'cinder' && (await p.focus()).marked);
  const card = (outfit) => p.see((id) => document.querySelector(`.card[data-outfit="${id}"]`).focus(), outfit), shown = () => p.see(() => document.querySelector('.card[aria-checked="true"]').dataset.outfit);
  await card('shogun');
  check('what the focus is on is made ready', (await p.reports('fit')).at(-1)?.skin === 'shogun', (await p.reports('fit')).at(-1));
  await p.press('Enter');
  check('Enter on a card puts the outfit on, with its own crest', (await p.me()).look.skin === 'shogun' && (await p.me()).look.crest === 'wings' && await value('skin') === 'Crimson' && await shown() === 'shogun' && await p.text('.who b') === 'Shogun', await p.me());
  await pick('skin', 'shogun-snow');
  check('its paints take the place of the others', await p.see(() => document.querySelectorAll('.pick[data-part="skin"] .tile').length) === 3 && /shogun-snow/.test(await p.see(() => document.querySelector('.card[data-outfit="shogun"] img').src)));
  await p.click('[data-tab="details"]');
  check('its crest has a name of its own', await value('crest') === 'Crescent', await value('crest'));
  await p.click('[data-tab="skin"]');
  await card('courier');
  await p.press('Enter');
  check('an outfit is found as it was left', (await p.me()).look.skin === 'cinder' && (await p.me()).look.crest === 'horns', await p.me());
  await p.click('[data-tab="details"]');
  check('the crests, the scarves and the colours are a tab further', await p.shown('.pick[data-part="crest"]') && !(await p.shown('.card')) && await value('crest') === 'Horns' && await value('scarf') === 'Checks' && await value('colour') === 'Red and blue');
  check('with red and blue it says what others see', await p.text('.pick-note') === 'Online everyone wears one colour. Yours is Jade.', await p.text('.pick-note'));
  await pick('scarf', 'flame');
  check('a scarf turns the camera to the back', (await p.me()).look.scarf === 'flame' && (await p.reports('show')).at(-1) === 'scarf');
  await p.click('.pick[data-part="colour"] [data-wear="4"]');
  check('one colour takes the place of red and blue', (await p.me()).look.duo === false && (await p.me()).color === 4 && await value('colour') === 'Lime' && await worn('colour') === '4' && !(await p.text('.pick-note')));
  await p.click('.pick[data-part="colour"] [data-wear="duo"]');
  check('and back, with the colour kept for races', (await p.me()).look.duo === true && (await p.me()).color === 4 && /Yours is Lime/.test(await p.text('.pick-note')));

  await p.click('[data-tab="trail"]');
  const note = () => p.text('.panel[data-tab="trail"] .pick-note'), picture = () => p.see(() => document.querySelector('.pick[data-part="trail"] .tile span').innerHTML);
  check('on the Trail tab the courier takes off', (await p.reports('fly')).at(-1) === true && await p.shown('.pick[data-part="trail"]') && !(await p.shown('.pick[data-part="skin"]')), await p.reports('fly'));
  check('every trail has a picture, every tint and length a swatch', await p.see(() => document.querySelectorAll('.tile .wisp').length === 10 && document.querySelectorAll('.tile .ink').length === 13));
  check('it shows what is picked by name', await value('trail') === 'Streaks' && await value('tint') === 'Matching' && await value('reach') === 'Medium');
  walk = await p.walk('.dresser :is(button, input, a), .to-settings');
  check('arrows reach everything there', walk.count > 27 && !walk.missed.length && !walk.lost.length, walk);
  const plain = await picture();
  await pick('trail', 'comet');
  check('Enter on a trail picks it', (await p.me()).look.trail === 'comet' && await value('trail') === 'Comet' && await worn('trail') === 'comet' && (await p.reports('show')).at(-1) === 'trail');
  await pick('tint', 'sunset');
  check('its colours are on all the pictures', (await p.me()).look.tint === 'sunset' && plain !== await picture() && (await p.reports('show')).at(-1) === 'tint');
  await p.click('.pick[data-part="reach"] [data-wear="long"]');
  check('and it can be longer', (await p.me()).look.reach === 'long' && await value('reach') === 'Long');
  check('it says what others see', await note() === 'From far off, others see it in your race colour, Lime.', await note());
  await pick('trail', 'none');
  check('None says that a race still shows one', /you still leave a thin one/.test(await note()), await note());
  await p.click('[data-tab="skin"]');
  check('back on the skins they land', (await p.reports('fly')).at(-1) === false && await p.shown('.pick[data-part="skin"]'));

  await p.click('.profile .name input');
  await p.type('wasd qe');
  await p.press('ArrowLeft', 'ArrowRight', 'Space');
  await p.type('1L4');
  check('letters go into the name and nowhere else', await p.view() === 'profile' && await p.sheet() === null && (await p.focus()).act === 'name' && (await p.reports('turn')).length === 0);
  await p.press('Enter');
  check('Enter keeps the name and leaves the field', (await p.me()).name === 'wasd qe 1L4' && (await p.focus()).tab === 'skin', { ...await p.me(), ...await p.focus() });
  await p.click('.profile .name input');
  await p.type('<b>x</b>');
  await p.press('Escape');
  check('Esc only ends the typing, and the name is cleaned', await p.view() === 'profile' && (await p.me()).name === 'bxb' && await p.see(() => document.querySelector('.profile .name input').value) === 'bxb', await p.me());
  await p.click('.profile .name input');
  await p.press('Backspace', 'Enter');
  check('an empty name brings the last one back', (await p.me()).name === 'bxb' && await p.see(() => document.querySelector('.profile .name input').value) === 'bxb');

  await p.press('KeyQ', 'KeyE');
  const turns = await p.reports('turn');
  check('Q and E turn the courier', turns.length === 2 && turns[0] < 0 && turns[1] > 0, turns);
  const room = await p.see(() => { const r = document.querySelector('.room').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await p.page.mouse.move(room.x, room.y);
  await p.page.mouse.down();
  await p.page.mouse.move(room.x + 90, room.y, { steps: 4 });
  await p.page.mouse.up();
  await p.page.mouse.move(room.x, room.y);
  check('dragging the courier turns them', (await p.reports('turn')).slice(2).reduce((a, b) => a + b, 0) === 90, await p.reports('turn'));

  await p.click('[data-tab="runs"]');
  const rows = await p.texts('.run');
  check('Best runs has every map with the best and the time still to come', rows.length === await p.see(() => preview.courses.length) && rows[0] === 'First Light 0:36.42' && rows.some((r) => /No time yet/.test(r)) && rows[3] === 'Stormchase 5,230 m', rows);
  await p.press('Escape');
  await p.press('Enter');
  check('the next visit starts with the skins again', await p.shown('.pick[data-part="skin"]') && !(await p.shown('.run')));

  await p.open('screen=profile&as=in&tab=runs');
  check('a signed-in player sees their places', (await p.texts('.run'))[0] === 'First Light 0:36.42 3rd of 8', (await p.texts('.run'))[0]);
  walk = await p.walk('.dresser :is(button, input, a), .to-settings');
  check('arrows reach everything there too', walk.count > 18 && !walk.missed.length && !walk.lost.length, walk);
  await p.see(() => document.querySelector('.run[data-board="5"]').focus());
  await p.press('Enter');
  check('a row opens the leaderboard of its map', await p.sheet() === 'Leaderboard' && await p.text('.board-map b') === 'Neon Meridian');
  await p.press('Escape');
  check('Esc comes back to that row', await p.sheet() === null && await p.view() === 'profile' && (await p.focus()).board === '5', await p.focus());

  await p.see(() => document.querySelector('[data-act="me-erase"]').focus());
  await p.press('Enter');
  check('Delete account asks first', (await p.calls('erase')).length === 0 && /Press again/.test(await p.text('.keep')) && (await p.focus()).act === 'me-erase', await p.focus());
  await wait(3200);
  check('and forgets the first press after a while', /Delete account/.test(await p.text('.keep')) && (await p.calls('erase')).length === 0);
  await p.press('Enter');
  await p.press('Enter');
  check('the second press deletes it', (await p.calls('erase')).length === 1);
  await wait(350);
  check('then it says so, and offers to sign in', /account is deleted/.test(await p.text('.keep')) && await p.shown('.keep .google') && (await p.focus()).shown && (await p.focus()).marked, { ...await p.focus(), text: await p.text('.keep') });

  await p.open('screen=profile&as=in&mute');
  await p.click('[data-act="me-erase"]');
  await p.click('[data-act="me-erase"]');
  await wait(350);
  check('a delete that fails says so', /still there/.test(await p.text('.keep')) && await p.shown('[data-act="me-sign-out"]'), await p.text('.keep'));
  await p.click('[data-act="me-sign-out"]');
  check('signing out makes it a guest\u2019s page', (await p.calls('signOut')).length === 1 && await p.shown('.keep .google'));
  await p.click('.keep .google');
  check('the Google button signs in and comes back here', (await p.calls('signIn'))[0] === 'profile');
  await wait(600);
  check('and then the page says it is saved', /saved to your account/.test(await p.text('.keep')), await p.text('.keep'));
  for (const [as, says, button] of [['asking', /One moment/, null], ['back', /Fetching your things/, 'me-sign-out'], ['lost', /No connection/, 'me-retry'], ['cut', /No connection/, 'me-sign-out'], ['failed', /did not work/, 'sign-in'], ['ended', /signed out/, 'sign-in'], ['none', /no accounts/, null]]) {
    await p.see((a) => preview.account.become(a), as);
    const got = { text: await p.text('.keep'), button: await p.see(() => document.querySelector('.keep button')?.dataset.act ?? null), wardrobe: await p.shown('.pick') };
    check(`${as}: it says so and the wardrobe still works`, says.test(got.text) && got.button === button && got.wardrobe, got);
  }
  await p.see(() => { delete preview.account.mute; preview.account.become('lost'); });
  await p.click('[data-act="me-retry"]');
  await wait(300);
  check('Try again brings the line back', await p.shown('.keep .google'));
}

async function board(p) {
  await p.open('screen=courses&all&as=in&rows=100&mine=400');
  await p.see(() => document.querySelector('.course[data-id="2"]').focus());
  await p.press('KeyL');
  check('L opens the leaderboard of the map with the focus', await p.sheet() === 'Leaderboard' && await p.text('.board-map b') === 'Stormcrown', await p.text('.board-map b'));
  await wait(300);
  const mine = () => p.see(() => { const list = document.querySelector('.board-list').getBoundingClientRect(), n = document.querySelector('.board-list .is-me'), r = n?.getBoundingClientRect(); return n && { text: n.innerText.replace(/\s+/g, ' ').trim(), seen: r.top > list.top - 2 && r.bottom < list.bottom + 2, on: document.elementFromPoint(r.x + r.width * 0.7, r.y + r.height / 2)?.closest('.is-me') === n }; });
  check('it has the first hundred and how many there are', (await p.see(() => document.querySelectorAll('.board-list li').length)) === 101 && await p.text('.board-map small') === '400 players', await p.text('.board-map small'));
  check('every row has a helmet', await p.see(() => [...document.querySelectorAll('.board-list li')].every((n) => n.querySelector('.face'))));
  const own = [await mine()];
  await p.see(() => { document.querySelector('.board-list').scrollTop = 1500; });
  own.push(await mine());
  await p.see(() => { document.querySelector('.board-list').scrollTop = 1e6; });
  own.push(await mine());
  check('my own row is in reach at place 400, wherever the list is', own.every((o) => o?.seen && o.on && o.text === '400 Swift Heron You 1:03.08'), own);
  await p.see(() => { document.querySelector('.board-list').scrollTop = 0; });
  const down = [];
  for (let i = 0; i < 3; i++) { await p.press('ArrowDown'); down.push(await p.see(() => Math.round(document.querySelector('.board-list').scrollTop))); }
  check('the down key goes through the list', down[0] > 60 && down[2] > down[1] && down[1] > down[0], down);
  await p.see(() => { document.querySelector('.board-list').scrollTop = 1e6; });
  await p.press('ArrowDown');
  check('and at its end to Done', (await p.focus()).act === 'close', await p.focus());
  const walk = await p.walk('.board :is(button, .board-list)');
  check('arrows reach everything on it', walk.count === 4 && !walk.lost.length && !walk.missed.filter((n) => !n.startsWith('board-turn')).length, walk);
  const map = await p.text('.board-map b');
  await p.press('ArrowRight');
  check('right goes to the next map', await p.text('.board-map b') !== map, await p.text('.board-map b'));
  await p.press('ArrowLeft');
  check('left goes back to it', await p.text('.board-map b') === map);
  await p.press('Escape');
  check('Esc comes back to the card', await p.sheet() === null && await p.view() === 'courses' && (await p.focus()).id === '2', await p.focus());
  await p.click('.to-board');
  check('the link beside Settings opens it too', await p.sheet() === 'Leaderboard');
  await p.click('.board [data-act="close"]');
  check('and Done closes it', await p.sheet() === null && await p.view() === 'courses');

  await p.open('screen=board&as=in&map=1&wait=60');
  await wait(250);
  check('a middle place is marked with You', (await mine()).text === '3 Swift Heron You 0:36.42' && (await p.see(() => document.querySelectorAll('.board-list li').length)) === 8, await mine());
  const tints = await p.see(() => [1, 2, 3, 4].map((n) => getComputedStyle(document.querySelector(`.board-list .p${n} b`)).color));
  check('gold, silver, bronze and the rest have four colours', new Set(tints).size === 4, tints);
  const asked = (await p.calls('board')).length;
  await p.press(...Array(9).fill('ArrowRight'));
  await wait(400);
  check('someone who runs through the maps asks for one of them', (await p.calls('board')).length === asked + 1, (await p.calls('board')).length - asked);
  await p.see(() => { preview.account.become('cut'); preview.account.mute = true; });
  await wait(300);
  check('without a line the rows stay, and it says so', (await p.see(() => document.querySelectorAll('.board-list li').length)) === 8 && await p.text('.board-map small') === 'No connection', await p.text('.board-map'));
  await p.press('ArrowRight');
  await wait(400);
  check('a map not seen before offers to try again', /No connection/.test(await p.text('.board-list')) && await p.shown('[data-act="board-retry"]'), await p.text('.board-list'));
  await p.see(() => { preview.account.mute = false; });
  await p.click('[data-act="board-retry"]');
  await wait(600);
  check('and trying again brings it', (await p.see(() => document.querySelectorAll('.board-list li').length)) >= 8, await p.text('.board-list'));

  // The first map answers late, when the second one is already up.
  await p.open('screen=board&as=in&map=1&wait=500');
  await p.press('ArrowRight');
  await wait(520);
  check('a late answer does not land on another map', /Fetching/.test(await p.text('.board-list')) && await p.text('.board-map b') === 'Stormcrown', await p.text('.board-list'));
  await wait(500);
  check('the right one does', /1:0/.test((await mine())?.text ?? ''), await mine());

  await p.open('screen=board&as=in&map=4&rows=3&mine=2');
  await wait(100);
  check('Stormchase counts metres', /5,230 m/.test((await mine()).text), await mine());
  await p.open('screen=board&as=in&map=3&rows=0&mine=0');
  await wait(100);
  check('an empty board asks for the first run', /Nobody has a time here yet/.test(await p.text('.board-list')));
  await p.open('screen=board&as=in&map=1&wait=never');
  await wait(400);
  check('a slow one says what it does, and can be left', /Fetching/.test(await p.text('.board-list')) && (await p.press('Escape'), await p.sheet()) === null);

  await p.open('screen=board&as=in&map=1');
  await p.see(() => {
    preview.account.answer = () => ({ rows: [{ place: 1, id: 'x', name: '<img src=x onerror=window.hacked=1>', color: '"><img src=x onerror=window.hacked=2>', look: { skin: '"><img src=x onerror=window.hacked=3>' }, value: 30 }], me: null, of: 1 });
    preview.account.tell('state');
  });
  await wait(300);
  check('what others are called is only ever text', await p.see(() => !window.hacked && !document.querySelector('.board-list img') && document.querySelector('.board-name').textContent.startsWith('<img')), await p.text('.board-list'));

  await p.open('screen=board&as=guest&map=1');
  check('a guest reads one sentence and has the Google button', /^See how fast.*0:36\.42 up\. Sign in with Google$/.test(await p.text('.board-list')) && (await p.focus()).act === 'sign-in', await p.text('.board-list'));
  await p.press('Enter');
  check('Enter signs in, and comes back to this board', (await p.calls('signIn'))[0] === 'board-1');
  await wait(800);
  check('then the times are there', (await mine())?.text === '3 Swift Heron You 0:36.42' && (await p.focus()).shown && (await p.focus()).marked, { ...await mine(), ...await p.focus() });
  for (const [as, says] of [['lost', /No connection/], ['none', /no leaderboards/], ['failed', /did not work/], ['asking', /Fetching/]]) {
    await p.open(`screen=board&as=${as}&map=1&wait=never`);
    await wait(350);
    check(`${as}: the board says so`, says.test(await p.text('.board-list')), await p.text('.board-list'));
  }
}

async function results(p) {
  const line = () => p.text('.res-place');
  await p.open('screen=results&as=in&said=placed&mine=3&rows=12');
  check('the line under the run says the place', await line() === 'L 3rd of 12 on the leaderboard', await line());
  check('it does not take the focus from Next course', (await p.focus()).act === 'next');
  await p.press('KeyL');
  check('L opens the board of that map', await p.sheet() === 'Leaderboard' && await p.text('.board-map b') === 'First Light');
  await p.press('Escape');
  check('Esc comes back to the results', await p.sheet() === null && (await p.see(() => document.querySelector('.soar-ui').dataset.screen)) === 'results' && (await p.focus()).act === 'next', await p.focus());
  await p.press('ArrowLeft');
  check('the line can be reached with the arrows', (await p.focus()).act === 'board', await p.focus());
  await p.press('Enter');
  check('and opened with Enter', await p.sheet() === 'Leaderboard');
  await p.press('Escape', 'KeyR');
  check('R still flies again', (await p.see(() => preview.log.some(([name]) => name === 'onRestart'))));
  for (const [query, says] of [['as=in&said=worse&mine=0', /^L Still 3rd of 12/], ['as=in&said=refused', /did not pass/], ['as=cut&said=cut', /No connection\. This run goes up later/], ['as=back&said=never', /Fetching your place/], ['as=guest&said=cut', /Sign in to put this run/]]) {
    await p.open(`screen=results&${query}`);
    check(`${query} reads right`, says.test(await line()), await line());
  }
  await p.click('.res-place');
  await p.click('.board .google');
  await wait(800);
  await p.press('Escape');
  check('after signing in from there the run has its place', await line() === 'L 3rd of 8 on the leaderboard', await line());
  await p.open('screen=results&as=none&said=cut');
  check('without sign-in there is no line', await line() === null);
  await p.press('KeyL');
  check('and L does nothing', await p.sheet() === null);
}

async function touch(p) {
  for (const where of PHONES) {
    await p.open('screen=title&all&as=in', where);
    await p.tap('.main[data-act="profile"]');
    await wait(350);
    check(`a tap opens the profile on ${where}`, await p.view() === 'profile');
    await p.tap('.card[data-outfit="shogun"]');
    await p.tap('.card[data-outfit="courier"]');
    await p.tap('[data-wear="blossom"]');
    await p.tap('[data-tab="details"]');
    await p.tap('[data-wear="halo"]');
    await p.tap('[data-wear="dots"]');
    await p.tap('[data-wear="7"]');
    const { look, color } = await p.me();
    check(`every row can be tapped on ${where}`, look.skin === 'blossom' && look.crest === 'halo' && look.scarf === 'dots' && color === 7 && !look.duo, { look, color });
    await p.tap('[data-tab="trail"]');
    for (const wear of ['bubbles', 'rainbow', 'short']) await p.tap(`[data-wear="${wear}"]`);
    const { trail, tint, reach } = (await p.me()).look;
    check(`and those of the trail on ${where}`, trail === 'bubbles' && tint === 'rainbow' && reach === 'short', { trail, tint, reach });
    await p.tap('[data-tab="runs"]');
    await p.tap('.run[data-board="11"]');
    await wait(400);
    check(`the last map can be reached and opened on ${where}`, await p.sheet() === 'Leaderboard' && await p.text('.board-map b') === 'Frosting Falls', await p.text('.board-map b'));
    await p.tap('[data-step="1"]');
    check(`the arrows of the board take a finger on ${where}`, await p.text('.board-map b') === 'Hourfall', await p.text('.board-map b'));
    await p.tap('.board [data-act="close"]');
    await p.tap('.profile .back');
    check(`and the way back on ${where}`, await p.view() === 'title');
    await p.tap('.main[data-act="courses"]');
    await wait(350);
    await p.tap('.to-board');
    check(`the link on the courses on ${where}`, await p.sheet() === 'Leaderboard');
  }
}

const LOOKS = {
  courses: 'screen=courses&all&as=in', guest: 'screen=profile&as=guest', details: 'screen=profile&as=guest&tab=details', 'one colour': 'screen=profile&as=in&duo=0&tab=details', 'long name': 'screen=profile&as=cut&long', sure: 'screen=profile&as=in&sure', failed: 'screen=profile&as=failed', none: 'screen=profile&as=none',
  trail: 'screen=profile&as=in&tab=trail', 'trail in one colour': 'screen=profile&as=guest&duo=0&tab=trail',
  runs: 'screen=profile&as=in&tab=runs&mine=112&rows=100', 'runs of a guest': 'screen=profile&as=lost&tab=runs', board: 'screen=board&as=in&map=9', 'long board': 'screen=board&as=in&map=1&rows=100&mine=400&long', 'board of a guest': 'screen=board&as=guest&map=11', 'lost board': 'screen=board&as=lost&map=1',
  placed: 'screen=results&as=in&said=placed', refused: 'screen=results&as=in&said=refused', 'results of a guest': 'screen=results&as=guest&said=cut',
};
async function tidy(p, where) {
  for (const [name, query] of Object.entries(LOOKS)) {
    await p.open(query, where);
    await p.see(() => Promise.race([new Promise((done) => setTimeout(done, 2500)), Promise.allSettled(document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime < 3000).map((a) => a.finished))]).then(() => {}));
    const bad = await p.audit();
    check(`${name} is tidy on ${where}`, !bad.length, bad.slice(0, 6));
    await p.shot(`${where}-${name.replaceAll(' ', '-')}`);
  }
}

// The game itself with the server of `vite` and its stand-in for Google. Run it on its own.
async function game(p) {
  const { page } = p, stamp = Date.now().toString(36).slice(-5), until = (fn, ...rest) => page.waitForFunction(fn, { timeout: 60000 }, ...rest).then(() => true, () => false);
  const boot = async (query) => {
    await page.goto(`${base}/${query}`, { waitUntil: 'load' });
    check(`the game starts at ${query || 'its front door'}`, await until(() => window.game?.state.run && !document.getElementById('boot')));
  };
  await page.setViewport({ width: 1280, height: 720 });
  await page.evaluateOnNewDocument(() => { if (!localStorage.getItem('soar.v5')) localStorage.setItem('soar.v5', JSON.stringify({ settings: { quality: 'low', master: 0 } })); });
  await boot('');
  await until(() => game.state.run.s > 60);
  const flying = await page.evaluate(() => ({ s: game.state.run.s, clock: game.state.run.clock }));
  await page.click('.main[data-act="profile"]');
  await wait(1200);
  const room = await page.evaluate(() => {
    const { wardrobe, avatar, camera, state } = game, box = document.querySelector('.room').getBoundingClientRect(), v = avatar.object3D.position.clone().project(camera);
    return { open: wardrobe.open, x: (v.x + 1) / 2 * innerWidth - box.x - box.width / 2, y: (1 - v.y) / 2 * innerHeight - box.y - box.height / 2, s: state.run.s, clock: state.run.clock };
  });
  check('the courier stands in the free part of the screen while the flight waits', room.open && Math.abs(room.x) < 40 && Math.abs(room.y) < 60 && room.s >= flying.s, room);
  await p.shot('real-profile');
  await page.click('[data-wear="gilded"]');
  await page.click('[data-wear="stripes"]');
  await wait(1300);
  check('the courier wears it at once', await page.evaluate(() => game.avatar.look.skin === 'gilded' && game.avatar.look.scarf === 'stripes'));
  await p.shot('real-scarf');
  await page.click('.profile .name input');
  await page.keyboard.type(`Ann ${stamp}`);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  await wait(150);
  const back = await page.evaluate(() => ({ open: game.wardrobe.open, clock: game.state.run.clock, near: game.avatar.object3D.position.distanceTo(game.state.run.flight.position) }));
  check('leaving goes on with the flight where it was', !back.open && back.clock > room.clock && back.clock < room.clock + 2 && back.near < 3, { back, room });

  await boot('?course=1&auto=1');
  check('the run is flown', await until(() => game.state.mode === 'results'));
  await wait(1500);
  check('a guest reads what signing in does with it', /Sign in to put this run/.test(await p.text('.res-place')), await p.text('.res-place'));
  await p.shot('real-results-guest');
  await page.keyboard.press('KeyL');
  await wait(400);
  await page.click('.board .google');
  check('signing in by the small window puts the run on the board', await until((name) => document.querySelector('.board-list .is-me .board-name')?.textContent === name, `Ann ${stamp}`), await p.text('.board-list'));
  await wait(600);
  await p.shot('real-board');
  await page.keyboard.press('Escape');
  check('and the line under the run says where it stands', /^L \d+(st|nd|rd|th) of \d+ on the leaderboard$/.test(await p.text('.res-place')), await p.text('.res-place'));
  await wait(300);
  await p.shot('real-results');

  const other = await Player.make();
  await other.page.setViewport({ width: 1280, height: 720 });
  await other.page.evaluateOnNewDocument(() => { if (!localStorage.getItem('soar.v5')) localStorage.setItem('soar.v5', JSON.stringify({ settings: { quality: 'low', master: 0 } })); });
  await page.close();
  await other.page.goto(`${base}/api/auth/google?to=board-1&as=bob${stamp}`, { waitUntil: 'load' });
  await other.page.waitForFunction((name) => [...document.querySelectorAll('.board-name')].some((n) => n.textContent === name), { timeout: 60000 }, `Ann ${stamp}`).then(() => check('someone else sees that run, right where Google sent them', true), async () => check('someone else sees that run, right where Google sent them', false, await other.text('.board-list')));
  check('the address is clean', new URL(other.page.url()).search === '', other.page.url());
  await other.shot('real-board-other');
  await other.page.goto(`${base}/?open=profile&signin=no`, { waitUntil: 'load' });
  await other.page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
  check('coming back without having signed in opens the place and cleans the address', await other.view() === 'profile' && new URL(other.page.url()).search === '', other.page.url());
  await other.page.evaluate(() => game.account.signOut());
  await other.page.goto(`${base}/?open=profile&signin=no`, { waitUntil: 'load' });
  await other.page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
  check('and says that it did not work', /did not work/.test(await other.text('.keep')), await other.text('.keep'));
}

const jobs = [], groups = args.length ? args : ['profile', 'board', 'results', 'touch', 'tidy'], known = { profile, board, results, touch, real: game };
for (const name of groups) {
  const [group, size] = name.split(':');
  if (group === 'tidy') jobs.push(...(size ? [size] : Object.keys(SIZES)).map((where) => [`tidy:${where}`, (p) => tidy(p, where)]));
  else if (known[group]) jobs.push([group, known[group]]);
  else { console.log(`no group ${name}. There are ${[...Object.keys(known), 'tidy', ...Object.keys(SIZES).map((s) => `tidy:${s}`)].join(', ')}`); await browser.close(); process.exit(2); }
}
await Promise.all(Array.from({ length: real ? 1 : 4 }, async () => {
  const p = await Player.make();
  while (jobs.length) {
    const [name, job] = jobs.shift();
    try { await job(p); } catch (e) { check(`${name} ran to the end`, false, e.message); }
  }
}));
await browser.close();
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
