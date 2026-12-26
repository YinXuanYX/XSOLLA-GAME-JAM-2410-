// Plays the Profile screen, the shop, the list of friends, the leaderboard and the line under a run the way a person does and
// checks what they would see. NO_HMR=1 npx vite --port 3133 --strictPort, then:
// node dev/account.check.mjs [profile] [shop] [friends] [news] [board] [results] [touch] [tidy] [real]
// No group means all but `real`. `tidy:portrait` checks one screen size, `tidy:portrait:shop` only what has "shop" in its name
// there. One browser runs all of it, four pages at a time.
// `real` needs the graphics card: two people fly First Light in the game itself and meet on its leaderboard. Only on the dev
// site, where a run that a bot has flown counts, and with a new database, where nobody has a name yet.
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { BANNERS } from '../src/net/banners.js';
import { PLACES } from '../src/net/friends.js';
import { CRESTS, OUTFITS, SCARVES, SKINS, VAPOURS } from '../src/net/looks.js';
import { COLORS } from '../src/net/protocol.js';
import { GOODS, SETS, offersOn } from '../src/net/shop.js';
import { START } from '../src/ui/shop-logic.js';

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
    player.page.on('pageerror', (e) => check('no page errors', false, String(e.stack ?? e.message).split('\n').slice(0, 6)));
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
  async click(selector) {
    try { await this.page.locator(selector).setTimeout(5000).click(); }
    catch (error) { throw new Error(`Clicking ${selector}: ${error.message}`, { cause: error }); }
    await wait(50);
  }
  // Waits until it is there and nothing lies over it, as somebody with a finger does.
  async tap(selector) {
    const spot = await this.until((s) => { const n = [...document.querySelectorAll(s)].find((m) => m.checkVisibility({ visibilityProperty: true })); if (!n) return null; n.scrollIntoView({ block: 'nearest' }); const r = n.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return n.contains(document.elementFromPoint(x, y)) && { x, y }; }, 3000, selector);
    if (!spot) return check(`${selector} is there to tap`, false, spot === null ? 'nowhere' : 'covered');
    await this.page.touchscreen.tap(spot.x, spot.y);
    await wait(80);
  }
  text(selector) { return this.see((s) => { const n = document.querySelector(s); return n?.checkVisibility({ visibilityProperty: true }) ? n.innerText.replace(/\s+/g, ' ').trim() : null; }, selector); }
  texts(selector) { return this.see((s) => [...document.querySelectorAll(s)].filter((n) => n.checkVisibility({ visibilityProperty: true })).map((n) => n.innerText.replace(/\s+/g, ' ').trim()), selector); }
  shown(selector) { return this.see((s) => Boolean(document.querySelector(s)?.checkVisibility({ visibilityProperty: true, opacityProperty: true })), selector); }
  // The same for what is still on its way in.
  async comes(selector) { return Boolean(await this.until((s) => document.querySelector(s)?.checkVisibility({ visibilityProperty: true, opacityProperty: true }), 2000, selector)); }
  view() { return this.see(() => document.querySelector('.menu').dataset.view); }
  sheet() { return this.see(() => document.querySelector('.sheet.on')?.getAttribute('aria-label') ?? null); }
  focus() { return this.see(() => { const n = document.activeElement; return { act: n.dataset.act ?? n.name ?? n.className, wear: n.dataset.wear, board: n.dataset.board, tab: n.dataset.tab, id: n.dataset.id, marked: Boolean(n.closest('.is-focus')), shown: n.checkVisibility({ visibilityProperty: true }) }; }); }
  me() { return this.see(() => ({ name: preview.profile.name, color: preview.profile.color, look: preview.profile.look })); }
  calls(name) { return this.see((n) => preview.account.calls.filter(([c]) => c === n).map(([, what]) => what ?? null), name); }
  reports(action, handler = 'onProfile') { return this.see((a, h) => preview.log.filter(([name, act]) => name === h && act === a).map(([, , data]) => data ?? null), action, handler); }
  // What `fn` returns as soon as it is true, or what it returns after `ms`.
  async until(fn, ms = 3000, ...rest) { let got; for (const end = Date.now() + ms; !(got = await this.see(fn, ...rest)) && Date.now() < end;) await wait(40); return got; }
  async shot(name) { if (out) await this.page.screenshot({ path: join(out, `${name}.png`) }); }

  // Walks everywhere the arrow keys lead from here and returns what is on the screen that they never get to. Behind each of
  // `tabs` is a page of its own. It stays on the one that is open, and only looks where the arrows lead from its tab.
  // What was drawn anew since the arrows got to it counts by its name.
  walk(scope, tabs = null) {
    return this.see((inside, pages) => {
      const name = (n) => [n.dataset.act ?? n.name ?? n.className, n.dataset.wear ?? n.dataset.id ?? n.dataset.board ?? n.dataset.tab ?? n.dataset.step ?? ''].join(' ').trim(), seen = new Set([document.activeElement]), lost = [];
      const isPage = (n) => pages && n.matches(pages), home = pages && document.querySelector(`:is(${pages})[aria-selected="true"]`);
      // Sideways first: that turns the page, and what is on it is drawn anew when it comes back.
      for (const from of seen) for (const code of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
        if (isPage(from) && from !== home) continue;
        if (home && home.getAttribute('aria-selected') !== 'true') home.click();
        from.focus();
        for (let i = 0; i < 90 && document.activeElement === from; i++) {
          const before = from.scrollTop;
          from.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
          if (from.scrollTop === before) break;
        }
        const now = document.activeElement;
        if (!now.checkVisibility({ visibilityProperty: true }) || !now.closest('.is-focus')) lost.push(`${code} from ${name(from)}`); else seen.add(now);
      }
      if (home && home.getAttribute('aria-selected') !== 'true') home.click();
      const all = [...document.querySelectorAll(inside)].filter((n) => n.checkVisibility({ visibilityProperty: true }) && n.getClientRects().length), gone = new Set([...seen].filter((n) => !n.isConnected).map(name));
      return { count: all.length, lost, missed: all.filter((n) => !seen.has(n) && !isPage(n)).map(name).filter((n) => !gone.has(n)) };
    }, scope, tabs);
  }

  // Every visible word sits inside the safe area and clear of all others, and every button takes a finger.
  audit() {
    return this.see(({ left = 0, right = 0, top = 0, bottom = 0 }, touch) => {
      const bad = [], leaves = [], root = document.querySelector('.soar-ui'), shown = (n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true });
      const scroller = (n) => { for (let p = n; p && p !== root; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p; };
      // The list of friends slides in over a screen that stays in view beside it, and may cut off what is written there.
      const beside = root.classList.contains('crew-open') ? '.screen' : null, walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const text = walk.currentNode.textContent.trim(), node = walk.currentNode.parentElement;
        if (!text || !shown(node) || node.closest('.veil, svg') || (beside && node.closest(beside))) continue;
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
        // A card in the corner lies over whatever is there.
        if (a.node === b.node || Boolean(a.node.closest('.knocks')) !== Boolean(b.node.closest('.knocks'))) return;
        const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
        if (x > 3 && y > Math.min(a.height, b.height) * 0.4) bad.push(`"${a.text}" covers "${b.text}"`);
      }));
      const pressed = [...root.querySelectorAll('button, .field, .dresser a')].filter((b) => shown(b) && !b.closest('[inert], .is-gone') && !(beside && b.closest(beside)) && b.getClientRects().length);
      if (touch) {
        for (const b of pressed) {
          // Small ones reach further than they look, with an empty ::after around them.
          const r = b.getBoundingClientRect(), more = getComputedStyle(b, '::after'), reach = (a, z) => (more.content === '""' && more.position === 'absolute' ? Math.max(0, -parseFloat(more[a])) + Math.max(0, -parseFloat(more[z])) : 0);
          const w = r.width + reach('left', 'right'), h = r.height + reach('top', 'bottom');
          if (h < 43.5 || w < 43.5) bad.push(`"${b.textContent.trim() || b.ariaLabel}" is only ${Math.round(w)} by ${Math.round(h)}`);
        }
        for (const k of root.querySelectorAll('kbd')) if (shown(k)) bad.push(`shows the key ${k.textContent}`);
      }
      // Buttons may not lie on each other either, whatever is written on them.
      const spots = pressed.map((b) => [b, b.getBoundingClientRect(), scroller(b)?.getBoundingClientRect()]).filter(([, r, s]) => !s || (r.bottom <= s.bottom + 1 && r.top >= s.top - 1));
      spots.forEach(([a, p], i) => spots.slice(i + 1).forEach(([b, q]) => {
        if (a.contains(b) || b.contains(a) || Boolean(a.closest('.knocks')) !== Boolean(b.closest('.knocks'))) return;
        // The cards of the courses lean in step, so only the boxes around them meet.
        if (a.matches('.course') && b.matches('.course')) return;
        if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 6 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 6) bad.push(`button "${a.textContent.trim() || a.ariaLabel}" lies on "${b.textContent.trim() || b.ariaLabel}"`);
      }));
      const room = [...document.querySelectorAll('.showcase-room')].find(shown), sheet = root.classList.contains('sheet-open');
      if (room && !sheet) { const r = room.getBoundingClientRect(); if (r.width < 70 || r.height < 120) bad.push(`the courier has only ${Math.round(r.width)} by ${Math.round(r.height)}`); }
      return [...new Set(bad)];
    }, this.insets, this.touch);
  }
}

async function profile(p) {
  await p.open('screen=title&all&as=guest');
  await p.press('Digit4');
  await p.until(() => document.querySelector('.pick').checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  check('4 opens it, and the courier comes', await p.view() === 'profile' && (await p.reports('enter')).length === 1);
  check('the skins come first, with the focus on their tab', (await p.focus()).tab === 'skin' && (await p.focus()).marked && await p.shown('.pick'), await p.focus());
  await p.press('Escape');
  check('Esc goes back to the entry it came from', await p.view() === 'title' && (await p.reports('leave')).length === 1 && (await p.focus()).act === 'profile', await p.focus());
  await p.press('Enter');
  check('Enter opens it too', await p.view() === 'profile');

  // Lays out one part of the look and returns the name of what is worn there.
  const lay = async (part) => {
    await p.click(part === 'skin' ? '.tabs [data-tab="skin"]' : '.tabs [data-tab="look"]');
    if (part !== 'skin') {
      await p.see((id) => document.querySelector(`.part[data-id="${id}"]`).focus(), part);
      await p.press('Enter');
    }
    return p.text('[data-tab="look"] .pick b');
  };
  const on = (part, wear) => p.see((a, b) => document.querySelector(`.tiles[data-part="${a}"] [data-wear="${b}"]`).focus(), part, wear), pick = async (part, wear) => { await on(part, wear); await p.press('Enter'); };
  const worn = (part) => p.see((a) => [...document.querySelectorAll(`[data-part="${a}"] [aria-checked="true"]`)].map((n) => n.dataset.wear).join(), part), tiles = (part, what) => p.see((a, b) => [...document.querySelectorAll(`.tiles[data-part="${a}"]:not([hidden]) .tile`)].filter((n) => n.firstChild.querySelector(b)).length, part, what);
  const names = [];
  for (const part of ['skin', 'crest', 'scarf', 'vapour', 'banner', 'colour']) names.push(await lay(part));
  check('it shows what is worn by name', names.join() === 'Midnight,Horns,Checks,Vapour,First Flight,Red and blue', names);
  check('with red and blue it says what others see', await p.text('[data-tab="look"] .pick-note') === 'Online everyone wears one colour. Yours is Jade.', await p.text('[data-tab="look"] .pick-note'));
  for (const [part, list, what] of [['skin', OUTFITS[0].skins, 'i'], ['crest', CRESTS, '.face'], ['scarf', SCARVES, '.cloth'], ['vapour', VAPOURS, 'svg'], ['banner', BANNERS, '.good-sky'], ['colour', ['duo', ...COLORS], 'i']]) {
    await lay(part);
    const shown = await p.see(() => document.querySelectorAll('[data-tab="look"] .tiles:not([hidden])').length), drawn = await tiles(part, what), walk = await p.walk('.dresser :is(button, input, a), .corner button', '.part');
    check(`${part}: everything there is has its picture, and nothing else is laid out`, shown === 1 && drawn === list.length, { shown, drawn });
    check(`${part}: arrows reach everything a guest has`, walk.count === list.length + (part === 'skin' ? OUTFITS.length + 10 : 15) && !walk.missed.length && !walk.lost.length, walk);
  }
  await lay('crest');
  const parts = [];
  for (let i = 0; i < 5; i++) { parts.push(await p.see(() => document.querySelector('[data-tab="look"] .tiles:not([hidden])').dataset.part)); await p.press('ArrowRight'); }
  check('the arrows go through the parts and lay each of them out', parts.join() === 'crest,scarf,vapour,banner,colour', parts);
  await lay('crest');
  const before = await p.see(() => document.querySelector('.tiles[data-part="crest"] .tile span').innerHTML);
  await lay('skin');
  await pick('skin', 'cinder');
  check('Enter on a skin puts it on', (await p.me()).look.skin === 'cinder' && await p.text('.pick b') === 'Cinder' && await worn('skin') === 'cinder' && (await p.reports('show')).at(-1) === 'skin');
  check('the focus stays where it was', (await p.focus()).wear === 'cinder' && (await p.focus()).marked);
  const card = (outfit) => p.see((id) => document.querySelector(`.card[data-outfit="${id}"]`).focus(), outfit), shown = () => p.see(() => document.querySelector('.card[aria-checked="true"]').dataset.outfit);
  await card('shogun');
  check('what the focus is on is made ready', (await p.reports('fit')).at(-1)?.skin === 'shogun', (await p.reports('fit')).at(-1));
  await p.press('Enter');
  check('Enter on a card puts the outfit on, with its own crest', (await p.me()).look.skin === 'shogun' && (await p.me()).look.crest === 'wings' && await p.text('.pick b') === 'Crimson' && await shown() === 'shogun' && await p.text('.who b') === 'Shogun', await p.me());
  await pick('skin', 'shogun-snow');
  check('its paints take the place of the others', await p.see(() => document.querySelectorAll('.tiles[data-part="skin"] .tile').length) === 3 && /shogun-snow/.test(await p.see(() => document.querySelector('.card[data-outfit="shogun"] img').src)));
  await p.click('[data-tab="look"]');
  check('its crest has a name of its own', await p.text('.pick b') === 'Crescent', await p.text('.pick b'));
  await p.click('[data-tab="skin"]');
  await card('courier');
  await p.press('Enter');
  check('an outfit is found as it was left', (await p.me()).look.skin === 'cinder' && (await p.me()).look.crest === 'horns', await p.me());
  await lay('crest');
  check('and the crests are shown on that helmet', before !== await p.see(() => document.querySelector('.tiles[data-part="crest"] .tile span').innerHTML));
  await lay('scarf');
  check('the scarves turn the camera to the back before one is picked', (await p.reports('face')).at(-1) === 'scarf', await p.reports('face'));
  await pick('scarf', 'flame');
  check('and Enter ties one on', (await p.me()).look.scarf === 'flame' && (await p.reports('show')).at(-1) === 'scarf');
  await lay('colour');
  await p.click('.tiles[data-part="colour"] [data-wear="4"]');
  check('one colour takes the place of red and blue', (await p.me()).look.duo === false && (await p.me()).color === 4 && await p.text('.pick b') === 'Lime' && await worn('colour') === '4' && !(await p.text('.pick-note')));
  await p.click('.tiles[data-part="colour"] [data-wear="duo"]');
  check('and back, with the colour kept for races', (await p.me()).look.duo === true && (await p.me()).color === 4 && /Yours is Lime/.test(await p.text('.pick-note')));

  await lay('skin');
  await on('skin', 'solaris');
  const solaris = { tile: await p.text('.tiles[data-part="skin"] [data-wear="solaris"]'), pick: await p.text('[data-tab="look"] .pick'), said: await p.see(() => document.activeElement.ariaLabel) };
  check('what is not theirs says its price', /^[\d,]+ Lumens$/.test(solaris.tile) && /^Solaris [\d,]+ Lumens in the shop$/.test(solaris.pick) && /^Solaris, [\d,]+ Lumens in the shop$/.test(solaris.said), solaris);
  await p.press('Enter');
  await wait(300);
  check('and leads to its place in the shop', await p.view() === 'shop' && await p.see(() => document.querySelector('.good.is-seen')?.dataset.id) === 'skin:solaris' && (await p.me()).look.skin === 'cinder');
  await p.press('Escape');
  check('from where Esc comes back to it', await p.view() === 'profile' && (await p.focus()).wear === 'solaris' && (await p.focus()).marked, await p.focus());

  await p.click('.tabs [data-tab="trail"]');
  const value = (part) => p.text(`.pick[data-part="${part}"] b`), pickTrail = async (part, wear) => { await p.see((a, b) => document.querySelector(`.pick[data-part="${a}"] [data-wear="${b}"]`).focus(), part, wear); await p.press('Enter'); };
  const note = () => p.text('.panel[data-tab="trail"] .pick-note'), picture = () => p.see(() => document.querySelector('.pick[data-part="trail"] .tile span').innerHTML);
  check('on the Trail tab the courier takes off', (await p.reports('fly')).at(-1) === true && await p.shown('.pick[data-part="trail"]') && !(await p.shown('[data-tab="look"] .parts')), await p.reports('fly'));
  check('every trail has a picture, every tint and length a swatch', await p.see(() => document.querySelectorAll('.tile .wisp').length === 10 && document.querySelectorAll('.tile .ink').length === 13));
  check('it shows what is picked by name', await value('trail') === 'Streaks' && await value('tint') === 'Matching' && await value('reach') === 'Medium');
  const trailWalk = await p.walk('.dresser :is(button, input, a), .corner button');
  check('arrows reach everything there', trailWalk.count > 27 && !trailWalk.missed.length && !trailWalk.lost.length, trailWalk);
  const plain = await picture();
  await pickTrail('trail', 'comet');
  check('Enter on a trail picks it', (await p.me()).look.trail === 'comet' && await value('trail') === 'Comet' && await worn('trail') === 'comet' && (await p.reports('show')).at(-1) === 'trail');
  await pickTrail('tint', 'sunset');
  check('its colours are on all the pictures', (await p.me()).look.tint === 'sunset' && plain !== await picture() && (await p.reports('show')).at(-1) === 'tint');
  await p.click('.pick[data-part="reach"] [data-wear="long"]');
  check('and it can be longer', (await p.me()).look.reach === 'long' && await value('reach') === 'Long');
  check('it says what others see', await note() === 'From far off, others see it in your race colour, Lime.', await note());
  await pickTrail('trail', 'none');
  check('None says that a race still shows one', /you still leave a thin one/.test(await note()), await note());
  await p.click('.tabs [data-tab="look"]');
  check('back on the look they land', (await p.reports('fly')).at(-1) === false && await p.shown('[data-tab="look"] .parts'));

  await p.click('.profile .name input');
  await p.type('wasd qe');
  await p.press('ArrowLeft', 'ArrowRight', 'Space');
  await p.type('1L4');
  check('letters go into the name and nowhere else', await p.view() === 'profile' && await p.sheet() === null && (await p.focus()).act === 'name' && (await p.reports('turn')).length === 0);
  await p.press('Enter');
  check('Enter keeps the name and leaves the field', (await p.me()).name === 'wasd qe 1L4' && (await p.focus()).tab === 'look', { ...await p.me(), ...await p.focus() });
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
  check('the next visit starts with the look again', await p.shown('.tiles[data-part="skin"]') && !(await p.shown('.run')));

  await p.open('screen=profile&as=in&part=banner&owned=banner:neon-meridian,vapour:aurora');
  check('there is nothing to press on a banner that is up', await worn('banner') === 'first-flight' && await p.shown('.showcase-flag'));
  await pick('banner', 'neon-meridian');
  await wait(150);
  check('one that was bought goes up in place of it', (await p.calls('wear')).join() === 'neon-meridian' && await worn('banner') === 'neon-meridian' && await p.see(() => document.querySelector('.showcase-flag .flag-art').dataset.banner) === 'neon-meridian', await p.calls('wear'));
  await p.see(() => { preview.account.mute = true; });
  await pick('banner', 'first-flight');
  await wait(150);
  check('and stays when the server does not answer, which it says', await worn('banner') === 'neon-meridian' && /did not answer/.test(await p.text('.pick-note')), await p.text('.pick-note'));
  await lay('vapour');
  await pick('vapour', 'aurora');
  check('a vapour is part of the look', (await p.me()).look.vapour === 'aurora' && !(await p.text('.pick-note')) && !(await p.shown('.showcase-flag')), await p.me());

  await p.open('screen=profile&as=in&tab=runs');
  check('a signed-in player sees their places', (await p.texts('.run'))[0] === 'First Light 0:36.42 3rd of 8', (await p.texts('.run'))[0]);
  const walk = await p.walk('.dresser :is(button, input, a), .corner button');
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

const PAGES = '.shelves [role="tab"]', seenWare = (p) => p.see(() => document.querySelector('.good.is-seen')?.dataset.id ?? null), purse = async (p) => Number((await p.text('.purse span')).replace(/\D/g, ''));
const cards = (p) => p.see(() => [...document.querySelectorAll('.good')].map((n) => n.dataset.id));
// What the courier has on right now for a look, or null when it is their own.
const tried = async (p) => (await p.reports('try')).at(-1);

async function shop(p) {
  await p.open('screen=title&all&as=guest');
  await p.press('Digit5');
  await wait(300);
  const [first] = await p.see(() => [Object.fromEntries(['shopper', 'purse'].map((c) => [c, document.querySelector(`.${c}`).checkVisibility({ visibilityProperty: true })]))]);
  check('5 opens the shop, and a guest has no purse', await p.view() === 'shop' && first.shopper && !first.purse && (await p.reports('enter')).length === 1, first);
  const today = (await cards(p))[0];
  check('the first thing on offer is looked at, with the focus on it', await seenWare(p) === today && (await p.focus()).id === today && (await p.focus()).marked, await p.focus());
  const offer = await p.until(() => document.querySelector('.ware .google')?.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
  check('a guest is told what signing in brings', await p.text('.ware-note') === `Sign in to buy it. ${START}` && offer, [await p.text('.ware-note'), offer]);
  for (const [tab, count] of [['featured', offersOn(Math.floor(Date.now() / 864e5)).length + SETS.length], ...['banner', 'skin', 'crest', 'scarf', 'vapour'].map((kind) => [kind, GOODS.filter((g) => g.kind === kind).length])]) {
    await p.see((id) => { const n = document.querySelector(`.shelves [role="tab"][data-id="${id}"]`); n.click(); n.focus(); }, tab);
    const all = await cards(p), walk = await p.walk('.shopper button, .corner button', PAGES);
    check(`${tab}: everything there is stands on the shelf`, all.length === count && await p.see(() => [...document.querySelectorAll('.good')].every((n) => n.querySelector('.good-art svg'))), { all, count });
    check(`${tab}: arrows reach all of it`, walk.count >= count + 10 && !walk.missed.length && !walk.lost.length, walk);
  }
  await p.see(() => { const n = document.querySelector('.shelves [role="tab"][data-id="skin"]'); n.click(); n.focus(); });
  await p.press('ArrowDown', 'ArrowRight');
  const skin = await seenWare(p), skins = GOODS.filter((g) => g.kind === 'skin').map((g) => g.key);
  check('whoever walks along a shelf sees everything on the courier', skins.indexOf(skin) > 0 && (await p.focus()).id === skin && (await tried(p)).skin === skin.split(':')[1] && (await p.reports('show')).at(-1) === 'skin', [skin, await tried(p)]);
  await p.press('Enter');
  check('Enter leads to what can be done with it', await p.see(() => document.activeElement.closest('.ware') !== null), await p.focus());
  await p.press('ArrowLeft');
  check('and left back to it', (await p.focus()).id === skin, await p.focus());
  await p.press('KeyQ', 'KeyE');
  const turns = await p.reports('turn');
  check('Q and E turn the courier here too', turns.length === 2 && turns[0] < 0 && turns[1] > 0, turns);
  const stage = await p.see(() => { const r = document.querySelector('.shop-stage').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height * 0.3 }; });
  await p.page.mouse.move(stage.x, stage.y);
  await p.page.mouse.down();
  await p.page.mouse.move(stage.x - 60, stage.y, { steps: 3 });
  await p.page.mouse.up();
  check('and so does dragging', (await p.reports('turn')).slice(2).reduce((a, b) => a + b, 0) === -60, await p.reports('turn'));
  await p.click('.shelves [role="tab"][data-id="banner"]');
  check('a banner hangs beside them', await p.comes('.shopper .showcase-flag') && await p.see(() => document.querySelector('.shopper .showcase-flag .flag-art').dataset.banner) === (await seenWare(p)).split(':')[1]);
  await p.press('Escape');
  check('Esc goes back to the entry, in the own look', await p.view() === 'title' && (await p.focus()).act === 'shop' && await tried(p) === null && (await p.reports('leave')).length === 1, await p.focus());
  await wait(600);
  const left = await p.see(() => ({ shapes: document.querySelectorAll('.shopper svg:not(.p-icon)').length, moving: document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getTiming().iterations === Infinity && !a.effect.target.closest('.veil') && !a.effect.target.checkVisibility({ visibilityProperty: true, opacityProperty: true })).length }));
  check('and nothing of it is left behind to slow the game down', left.shapes === 0 && left.moving === 0, left);
  await p.press('Digit5');
  await p.click('.ware .google');
  check('the Google button comes back to the shop', (await p.calls('signIn'))[0] === 'shop', await p.calls('signIn'));
  await wait(700);
  check('and then there is a purse with something in it', /\u221e|\d/.test(await p.text('.purse span')) && await p.shown('.ware [data-act="shop-buy"], .ware [data-act="shop-tab"]'), await p.text('.purse span'));

  // With 1,000 to spend.
  await p.open('screen=shop&as=in&coins=1000&tab=skin&see=skin:sugar');
  check('it says what it costs, and the purse what there is', await p.text('.ware h3') === 'Sugar Rush' && await purse(p) === 1000 && /^Buy ?\d+/.test(await p.text('[data-act="shop-buy"]')), await p.text('.ware'));
  const price = Number((await p.text('[data-act="shop-buy"]')).match(/\d+/)[0]);
  await p.click('[data-act="shop-buy"]');
  check('buying asks first, with the focus on the answer', (await p.calls('buy')).length === 0 && await p.text('.ware h3') === 'Sugar Rush?' && (await p.focus()).act === 'shop-sure' && (await p.text('.ware-note')) === `${price} of your 1,000 Lumens. ${1000 - price} stay.`, await p.text('.ware'));
  await p.press('Escape');
  check('Esc only takes the question back', await p.view() === 'shop' && await p.text('.ware h3') === 'Sugar Rush' && (await p.focus()).act === 'shop-buy', await p.focus());
  await p.press('Enter');
  await p.see(() => document.querySelector('[data-act="shop-not"]').click());
  check('so does Not now', (await p.calls('buy')).length === 0 && (await p.focus()).act === 'shop-buy');
  await p.press('Enter', 'Enter');
  await wait(250);
  const bought = { buys: await p.calls('buy'), note: await p.text('.ware-note'), focus: await p.focus(), cheers: (await p.reports('cheer')).length, look: (await p.me()).look.skin };
  check('two presses buy it, once and for the price that was shown', bought.buys.join() === 'skin:sugar' && bought.note === 'It is yours.' && bought.focus.act === 'shop-wear' && bought.cheers === 1 && bought.look === 'midnight', bought);
  await wait(1000);
  check('the purse counts down to what is left', await purse(p) === 1000 - price, await purse(p));
  check('and the card says whose it is', /Yours/.test(await p.text('.good[data-id="skin:sugar"]')) && /^1 of/.test(await p.text('.shop-day')), await p.text('.shop-day'));
  await p.press('Enter');
  check('one more press puts it on', (await p.me()).look.skin === 'sugar' && (await p.focus()).act === 'shop-off' && /On/.test(await p.text('.good[data-id="skin:sugar"]')), { ...await p.me(), ...await p.focus() });
  await p.press('Enter');
  check('and another one takes it off', (await p.me()).look.skin === SKINS[0].id && (await p.focus()).act === 'shop-wear', { ...await p.me(), ...await p.focus() });
  await p.click('.shelves [role="tab"][data-id="crest"]');
  await p.click('.good[data-id="crest:starlight"]');
  const more = await p.text('.ware .link');
  check('what is too dear says how far off it is', !(await p.shown('[data-act="shop-buy"]')) && /^Earn [\d,]+ more$/.test(more), more);
  await p.click('.ware .link');
  check('and leads to what flying brings in', await p.see(() => document.querySelectorAll('.book-earn li').length) === 5 && /Sugar Rush/.test(await p.text('.shelves .panel')) && await p.see(() => document.querySelector('.purse').classList.contains('is-on')), await p.text('.shelves .panel'));

  await p.open('screen=shop&as=in&coins=5000&see=set:sugar&owned=scarf:chevrons');
  const set = { parts: await p.texts('.ware-parts li'), buy: await p.text('[data-act="shop-buy"]') };
  check('a set only costs what is missing of it', set.parts.length === 3 && await p.see(() => document.querySelectorAll('.ware-parts .is-mine').length) === 1 && Number(set.buy.match(/\d+/)[0]) < 1100, set);
  await p.click('[data-act="shop-buy"]');
  await p.press('Enter');
  await wait(250);
  await p.press('Enter');
  await wait(150);
  check('and goes on in one press, with its banner', (await p.me()).look.skin === 'sugar' && (await p.me()).look.scarf === 'chevrons' && (await p.calls('wear')).join() === 'frosting-kingdom', { ...await p.me(), wear: await p.calls('wear') });

  await p.open('screen=shop&as=in&coins=5000&tab=vapour&see=vapour:neon');
  await p.see(() => { preview.account.mute = true; });
  await p.click('[data-act="shop-buy"]');
  await p.press('Enter');
  await wait(200);
  check('without an answer nothing is gone, and it says so', await purse(p) === 5000 && /did not answer/.test(await p.text('.ware-note')) && (await p.focus()).act === 'shop-buy' && (await p.reports('cheer')).length === 0, await p.text('.ware'));
  for (const [as, says, act] of [['lost', /No connection/, 'shop-retry'], ['none', /no accounts/, null], ['asking', /One moment/, null], ['failed', /Sign in to buy it/, 'sign-in']]) {
    await p.see((a) => preview.account.become(a), as);
    const got = { note: await p.text('.ware-note'), act: await p.see(() => document.querySelector('.ware button')?.dataset.act ?? null), cards: (await cards(p)).length };
    check(`${as}: it says so, and everything can still be tried on`, says.test(got.note) && got.act === act && got.cards === 4, got);
  }
  await p.open('screen=shop&as=in&owned=banner:neon-meridian&tab=banner&see=banner:neon-meridian');
  await p.see(() => { preview.account.mute = true; });
  await p.click('[data-act="shop-wear"]');
  await wait(200);
  check('a banner that could not be hung leaves the old one, and it says so', /the old one still hangs/.test(await p.text('.ware-note')) && (await p.focus()).act === 'shop-wear', await p.text('.ware'));
}

async function friends(p) {
  const paste = () => p.see(() => { window.copied = []; Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied.push(text); } } }); }), copied = () => p.see(() => window.copied);
  const tab = () => p.see(() => document.querySelector('.crew').dataset.tab), names = () => p.texts('.mate-name'), titles = () => p.texts('.crew-list h3'), deeds = () => p.texts('.crew-list .deed'), tag = () => p.see(() => document.querySelector('.my-tag').textContent), sent = () => p.see(() => preview.crowd.sent.filter((m) => m.type !== 'ping')), races = (action) => p.reports(action, 'onRace');
  await p.open('screen=title&all&as=guest');
  await p.press('KeyF');
  check('F opens the list of friends', await p.sheet() === 'Friends');
  check('a guest reads what it is for and has the Google button', await p.comes('.crew .google') && /up to 30 friends/.test(await p.text('.crew-list')) && (await p.focus()).act === 'sign-in', { text: await p.text('.crew-list'), ...await p.focus() });
  check('and can invite with a link all the same', await p.comes('.here-make') && /They need no account/.test(await p.text('.crew-here')) && !(await p.shown('.crew-tabs')), await p.text('.crew-here'));
  await p.press('Enter');
  check('the button comes back to the list', (await p.calls('signIn'))[0] === 'friends');
  await p.until(() => document.querySelectorAll('.mate').length);
  check('where the friends are then', (await names()).length === 8 || await tab() === 'asks', await names());
  await p.press('Escape');
  check('Esc closes it', await p.sheet() === null && await p.view() === 'title');
  await p.open('screen=title&all&as=guest&crew=list');
  await p.click('.here-make');
  check('a guest opens a lobby from there', await p.sheet() === null && JSON.stringify(await races('host')) === '[{}]', await races('host'));

  await p.open('screen=title&all&as=in&friends=12&asks=2&asking=1&invites=1');
  await p.until(() => document.querySelector('.corner .badge')?.textContent);
  check('the corner says how many are online and what waits', await p.text('.corner .badge') === '3' && await p.text('.corner .crew-online') === '8', [await p.text('.corner .badge'), await p.text('.corner .crew-online')]);
  await p.click('.corner .to-friends');
  check('with something waiting it opens there', await tab() === 'asks' && (await titles()).join() === 'Game invites 1,Friend requests 2,Sent requests 1', await titles());
  check('and each kind has the answers players know', (await deeds()).join() === 'Decline,Join,Decline,Accept,Decline,Accept,Cancel', await deeds());
  for (const each of ['list', 'asks', 'add']) {
    await p.see((id) => { const n = document.querySelector(`.crew [data-tab="${id}"][role="tab"]`); n.click(); n.focus(); }, each);
    const walk = await p.walk('.crew .crew-in :is(button, input)', '.crew [role="tab"]');
    check(`${each}: arrows reach everything`, walk.count >= { list: 20, asks: 10, add: 6 }[each] && !walk.missed.length && !walk.lost.length, walk);
  }
  await p.see(() => document.querySelector('.crew [data-tab="list"][role="tab"]').focus());
  await p.press('ArrowRight', 'ArrowRight');
  check('left and right go from tab to tab', await tab() === 'add' && (await p.focus()).tab === 'add', await p.focus());
  await p.press('ArrowLeft', 'ArrowLeft');
  const states = await p.see(() => [...document.querySelectorAll('.mate')].map((n) => n.className.match(/is-(\w+)/)[1]));
  check('whoever can be flown with comes first', states.join() === [...states].sort((a, b) => PLACES.indexOf(a) - PLACES.indexOf(b)).join() && states[0] === 'party', states);
  check('who is online stands apart from who is not', (await titles()).join() === 'Online 8,Offline 4' && await p.text('.crew-now') === '8 of 12 online', [await titles(), await p.text('.crew-now')]);
  const rows = await p.see(() => [...new Set([...document.querySelectorAll('.mate')].map((n) => `${n.querySelector('.mate-line').textContent.replace(/\d+[mhd] ago|\d+ \w{3}$/, 'a while')}: ${[...n.querySelectorAll('.deed')].map((b) => b.innerText.trim())}`))].sort());
  check('each says where they are, and has the button for what can be done', rows.join() === ['Custom lobby \u00b7 2/8: Join', 'Custom lobby \u00b7 8/8: Invite', 'In race \u00b7 5/8: Invite', 'In race \u00b7 Ranked: Invite', 'Offline \u00b7 a while: ', 'Online: Invite', 'Ranked 3v3 \u00b7 1/3: Join', 'Ranked 3v3 \u00b7 2/3 \u00b7 Closed: Invite'].join(), rows);
  check('and the line above says what an invitation does', /custom lobby opens for you both/.test(await p.text('.crew-here')), await p.text('.crew-here'));
  const top = (await names())[0];
  await p.click('.mate-who');
  check('a row unfolds and says more', /Friend code/.test(await p.text('.mate-more')) && /Friends since/.test(await p.text('.mate-more')) && await p.comes('.card-flag .flag') && await p.see(() => document.querySelector('.mate-who').getAttribute('aria-expanded')) === 'true', await p.text('.mate-more'));
  await paste();
  await p.click('[data-act="friend-tag"]');
  await wait(50);
  check('one press copies the code of a friend, and says so', (await copied()).join() === await p.text('.card-tag') && await p.text('[data-act="friend-tag"]') === 'Copied', [await copied(), await p.text('.card-do')]);
  await p.click('[data-act="friend-remove"]');
  check('taking somebody off the list asks first', await p.text('[data-act="friend-remove"]') === 'Confirm?' && (await names())[0] === top && (await p.focus()).act === 'friend-remove', await p.focus());
  await p.press('Enter');
  await wait(200);
  check('the second press does it', !(await names()).includes(top) && await p.text('.crew-now') === '7 of 11 online' && (await p.focus()).shown, await p.text('.crew-now'));

  await p.see(() => document.querySelector('[name="filter"]').focus());
  await p.type('LY');
  const some = await names();
  check('letters leave only the friends who have them in their name', some.length > 0 && some.length < 11 && some.every((name) => /ly/i.test(name)), some);
  await p.type('zz');
  check('and it says when there is none', (await names()).length === 0 && await p.text('.find-text') === 'No friend called \u201cLYzz\u201d.', await p.text('.crew-list'));
  await p.press('Escape');
  check('Esc empties the field first', (await names()).length === 11 && await p.sheet() === 'Friends', await names());

  await p.click('.crew [data-tab="add"][role="tab"]');
  check('Add friend has the own code and leads to the field', await tag() === 'K7M9PQ' && (await p.focus()).act === 'mate', [await tag(), await p.focus()]);
  await p.click('[data-act="friend-copy"]');
  await wait(50);
  check('one press copies it, and says so', (await copied()).at(-1) === 'K7M9PQ' && await p.text('[data-act="friend-copy"]') === 'Copied', [await copied(), await p.text('[data-act="friend-copy"]')]);
  await p.see(() => document.querySelector('[name="mate"]').focus());
  await p.type('f1 qe y n');
  await p.press('Space');
  check('letters go into the field and nowhere else', await p.sheet() === 'Friends' && await p.see(() => document.querySelector('[name="mate"]').value) === 'f1 qe y n ' && (await sent()).length === 0, await p.see(() => document.querySelector('[name="mate"]').value));
  await p.until(() => /No player/.test(document.querySelector('.found-text')?.textContent ?? ''));
  check('nobody of that name is told apart from still looking', await p.text('.found-text') === 'No player found for \u201cf1 qe y n\u201d. Check the spelling, or ask for their friend code.', await p.text('.crew-list'));
  await p.see(() => document.querySelector('[name="mate"]').select());
  await p.type('ly');
  await p.until(() => document.querySelectorAll('.crew-list .mate').length);
  const found = await deeds();
  check('two letters find pilots, each with what they are to us', found.length > 0 && found.every((t) => ['Add friend', 'Accept', 'Pending', 'Friends'].includes(t)), found);
  await p.press('Enter');
  check('Enter goes to the first of them', (await p.focus()).act?.startsWith('friend-'), await p.focus());
  const who = await p.see(() => { const n = [...document.querySelectorAll('.crew-list .deed')].find((b) => b.innerText.trim() === 'Add friend'); n?.focus(); return n?.closest('.mate').querySelector('.mate-name').textContent ?? null; });
  await p.press('Enter');
  await wait(200);
  check('Add friend asks them, and says that it has', who !== null && await p.see((name) => [...document.querySelectorAll('.crew-list .mate')].find((n) => n.querySelector('.mate-name').textContent === name)?.querySelector('.deed').innerText.trim(), who) === 'Pending' && await p.text('.crew-says') === `Friend request sent to ${who}`, [who, await p.text('.crew-says')]);

  // The button beside the field sends a request to whoever has the code in it.
  const { code, whose } = await p.see(() => { const known = Object.values(preview.crowd.lists).flat(), one = preview.crowd.strangers.find((s) => !known.some((k) => k.friendCode === s.friendCode)); return { code: one.friendCode, whose: one.name }; }), idle = () => p.see(() => document.querySelector('.add-send').classList.contains('is-idle'));
  const fill = async (words) => { await p.see(() => { const n = document.querySelector('[name="mate"]'); n.focus(); n.select(); }); await (words ? p.type(words) : p.press('Backspace')); };
  await fill('');
  await p.click('.add-send');
  check('with nothing in the field Send request says what goes there', /Type a friend code or a name first/.test(await p.text('.crew-says')) && await idle() && (await p.focus()).act === 'mate', await p.text('.crew-says'));
  await fill(code.slice(0, 4));
  await p.click('.add-send');
  check('and with half a code how long one is', /A friend code has 6 characters/.test(await p.text('.crew-says')) && await idle(), await p.text('.crew-says'));
  await fill('k7m-9pq');
  check('the own code is known as such', await p.text('.add-send') === 'Your own code' && await p.see(() => document.querySelector('.add-send').getAttribute('aria-disabled')) === 'true', await p.text('.add-send'));
  await fill(`${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`);
  check('a whole code lights the button up', await p.text('.add-send') === 'Send request' && !(await idle()), await p.text('.add-send'));
  await p.click('.add-send');
  await wait(150);
  check('one press sends the request, and says to whom', await p.text('.crew-says') === `Friend request sent to ${whose}` && await p.text('.add-send') === 'Pending', [await p.text('.crew-says'), await p.text('.add-send'), whose]);
  await p.see(() => document.querySelector('[name="mate"]').focus());
  await p.press('Escape', 'Escape');
  check('Esc leaves the field first and the list then', await p.sheet() === null);

  await p.open('screen=title&all&as=in&deaf&crew=list');
  await wait(200);
  check('without a line it says that it connects, and has everybody', await p.text('.crew-now') === 'Connecting\u2026' && (await names()).length === 8, await p.text('.crew-now'));
  await p.open('screen=title&all&as=in&wait=never&crew=add');
  await paste();
  await p.click('[data-act="friend-copy"]');
  await wait(50);
  check('as long as the code is not here, nothing is copied', (await copied()).length === 0 && await p.text('[data-act="friend-copy"]') === 'Copy code', [await copied(), await p.text('.crew-list')]);
}

// Cards in the corner, and what the list says when something is missing.
async function news(p) {
  const tab = () => p.see(() => document.querySelector('.crew').dataset.tab), titles = () => p.texts('.crew-list h3'), sent = () => p.see(() => preview.crowd.sent.filter((m) => m.type !== 'ping')), races = (action) => p.reports(action, 'onRace');
  await p.open('screen=title&all&as=in');
  await wait(100);
  await p.see(() => preview.crowd.invite('party', 1));
  await wait(300);
  const crest = await p.comes('.knock .crest'), card = await p.text('.knock');
  check('an invitation comes as a card and leaves the focus where it is', /^Game invite (30|29|28)s /i.test(card) && /Ranked 3v3 party \u00b7 1\/3/.test(card) && /Y Join N Decline$/.test(card) && crest && await p.shown('.knock .ring-at.is-party') && (await p.focus()).act === 'courses', { card, ...await p.focus() });
  await p.press('KeyN');
  await wait(320);
  check('N declines it', !(await p.shown('.knock')) && (await sent()).at(-1)?.join === false && (await races('visit')).length === 0, await sent());
  await p.see(() => preview.crowd.invite('room', 0));
  await wait(100);
  await p.press('KeyY');
  await wait(320);
  check('Y takes them there', (await sent()).at(-1)?.join === true && (await races('visit'))[0]?.kind === 'room' && (await races('visit'))[0]?.code === 'PUMA', await races('visit'));
  await p.see(() => preview.crowd.asks());
  await wait(100);
  check('somebody who asks to be friends has a card as well', /^Friend request /i.test(await p.text('.knock')) && /wants to be your friend Y Accept N Ignore$/.test(await p.text('.knock')), await p.text('.knock'));
  await p.press('KeyY');
  await wait(400);
  check('Y accepts, and a line says so', /is your friend now/.test((await p.texts('.knock:not(.is-gone)')).join()), await p.texts('.knock'));
  await p.see(() => { preview.ui.showGame(preview.COURSES[0]); preview.crowd.invite('room', 2); });
  await wait(300);
  check('in flight an invitation is one quiet line without buttons, and says where it waits', /invited you Press F after the race$/.test(await p.text('.knock.is-passing')) && !(await p.shown('.knock button')), await p.text('.knock'));
  await p.press('KeyY');
  check('and no key answers it there', (await sent()).filter((m) => m.type === 'answer').length === 2, await sent());
  await p.see(() => preview.open.results());
  await wait(300);
  check('after the run it has its card', await p.shown('.knock.is-asking') && await p.shown('.knock [data-act="knock-yes"]'), await p.text('.knock'));

  await p.open('screen=title&all&as=in&crew=asks&refuse=full');
  await p.until(() => document.querySelector('[data-act="friend-accept"]'));
  await p.click('[data-act="friend-accept"]');
  await wait(200);
  check('what the server refuses is said, and nothing changes', /30/.test(await p.text('.crew-says')) && (await titles()).includes('Friend requests 2'), await p.text('.crew-says'));
  await p.open('screen=title&all&as=in&friends=0&asks=0&asking=0');
  await p.press('KeyF');
  await p.until(() => document.querySelector('.my-tag i')?.textContent);
  check('without any friends it opens where they are found', await tab() === 'add' && (await p.focus()).act === 'mate', { tab: await tab(), ...await p.focus() });
  await p.click('.crew [data-tab="list"][role="tab"]');
  check('and the empty list leads to a lobby with a link, or to the first friend', await p.comes('.here-make') && /Your friends list is empty/.test(await p.text('.crew-list')) && await p.text('.crew-list .deed') === 'Add a friend', await p.text('.crew-in'));
  await p.click('.crew-list .deed');
  check('which is one press away', await tab() === 'add' && (await p.focus()).act === 'mate', { tab: await tab(), ...await p.focus() });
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
  const walk = await p.walk('.board :is(button:not(.bond), .board-list)');
  check('arrows reach everything on it', walk.count === 4 && !walk.lost.length && !walk.missed.filter((n) => !n.startsWith('board-turn')).length, walk);
  const map = await p.text('.board-map b');
  await p.press('ArrowRight');
  check('right goes to the next map', await p.text('.board-map b') !== map, await p.text('.board-map b'));
  await p.press('ArrowLeft');
  check('left goes back to it', await p.text('.board-map b') === map);
  // The arrows belong to the maps and the list. Whoever wants to add somebody from here gets there with Tab.
  await p.see(() => document.querySelector('.board-list').focus());
  await p.press('Tab');
  const adds = await p.see(() => ({ act: document.activeElement.dataset.act, says: document.activeElement.ariaLabel }));
  await p.press('Enter');
  await wait(200);
  check('Tab leads to the first pilot who can be asked, and Enter asks them', adds.act === 'friend-add' && /^Add .+ as a friend$/.test(adds.says) && await p.see(() => document.querySelector('.board-list .bond').className) === 'bond is-outgoing', { adds, now: await p.see(() => document.querySelector('.board-list .bond').outerHTML.slice(0, 120)) });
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
    for (const [part, wear] of [['skin', 'blossom'], ['crest', 'halo'], ['scarf', 'dots'], ['colour', '7']]) {
      if (part === 'skin') {
        await p.tap('.card[data-outfit="shogun"]');
        await p.tap('.card[data-outfit="courier"]');
      } else {
        if (part === 'crest') await p.tap('.tabs [data-tab="look"]');
        await p.tap(`.part[data-id="${part}"]`);
      }
      await p.tap(`.tiles[data-part="${part}"] [data-wear="${wear}"]`);
    }
    const { look, color } = await p.me();
    check(`every row can be tapped on ${where}`, look.skin === 'blossom' && look.crest === 'halo' && look.scarf === 'dots' && color === 7 && !look.duo, { look, color });
    await p.tap('.tabs [data-tab="trail"]');
    for (const wear of ['bubbles', 'rainbow', 'short']) await p.tap(`[data-tab="trail"] [data-wear="${wear}"]`);
    const { trail, tint, reach } = (await p.me()).look;
    check(`and those of the trail on ${where}`, trail === 'bubbles' && tint === 'rainbow' && reach === 'short', { trail, tint, reach });
    await p.tap('.tabs [data-tab="runs"]');
    const { first, last } = await p.see(() => { const [first, last] = [0, -1].map((n) => { const { id, name } = preview.courses.at(n); return { id, name }; }); return { first, last }; });
    await p.tap(`.run[data-board="${last.id}"]`);
    await wait(400);
    check(`the last map can be reached and opened on ${where}`, await p.sheet() === 'Leaderboard' && await p.text('.board-map b') === last.name, await p.text('.board-map b'));
    await p.tap('[data-step="1"]');
    check(`the board wraps from the last map to the first on ${where}`, await p.text('.board-map b') === first.name, await p.text('.board-map b'));
    await p.tap('.board [data-act="close"]');
    await p.tap('.profile .back');
    check(`and the way back on ${where}`, await p.view() === 'title');
    await p.tap('.main[data-act="courses"]');
    await wait(350);
    await p.tap('.to-board');
    check(`the link on the courses on ${where}`, await p.sheet() === 'Leaderboard');

    await p.open('screen=title&all&as=in&coins=3000', where);
    await p.tap('.main[data-act="shop"]');
    await wait(350);
    await p.tap('.shelves [role="tab"][data-id="crest"]');
    await p.tap('.good[data-id="crest:dragon"]');
    await p.tap('[data-act="shop-buy"]');
    await p.tap('[data-act="shop-sure"]');
    await wait(250);
    await p.tap('[data-act="shop-wear"]');
    check(`buying and wearing takes a finger on ${where}`, (await p.calls('buy')).join() === 'crest:dragon' && (await p.me()).look.crest === 'dragon', { buys: await p.calls('buy'), ...await p.me() });
    await p.tap('.shopper .back');
    await p.tap('.to-friends');
    await wait(350);
    check(`so does the list of friends on ${where}`, await p.sheet() === 'Friends');
    await p.tap('.crew [data-tab="asks"][role="tab"]');
    await p.tap('[data-act="friend-accept"]');
    await wait(150);
    await p.tap('.crew [data-tab="list"][role="tab"]');
    await wait(100);
    check(`somebody who has asked is a friend after one tap on ${where}`, / of 9 online$/.test(await p.text('.crew-now') ?? await p.see(() => document.querySelector('.crew-now').textContent)), await p.see(() => document.querySelector('.crew-now').textContent));
    await p.tap('.crew [data-act="close"]');
    await p.see(() => preview.crowd.invite('room', 0));
    await wait(300);
    await p.tap('[data-act="knock-yes"]');
    check(`and an invitation is one tap on ${where}`, (await p.reports('visit', 'onRace')).length === 1);
  }
}

const LOOKS = {
  courses: 'screen=courses&all&as=in', guest: 'screen=profile&as=guest', 'one colour': 'screen=profile&as=in&duo=0', 'long name': 'screen=profile&as=cut&long', sure: 'screen=profile&as=in&sure', failed: 'screen=profile&as=failed', none: 'screen=profile&as=none',
  trail: 'screen=profile&as=in&tab=trail', 'trail in one colour': 'screen=profile&as=guest&duo=0&tab=trail',
  runs: 'screen=profile&as=in&tab=runs&mine=112&rows=100', 'runs of a guest': 'screen=profile&as=lost&tab=runs', board: 'screen=board&as=in&map=9', 'long board': 'screen=board&as=in&map=1&rows=100&mine=400&long', 'board of a guest': 'screen=board&as=guest&map=11', 'lost board': 'screen=board&as=lost&map=1',
  placed: 'screen=results&as=in&said=placed&pay=225', refused: 'screen=results&as=in&said=refused', 'results of a guest': 'screen=results&as=guest&said=cut',
  crests: 'screen=profile&as=in&part=crest&owned=crest:dragon', banners: 'screen=profile&as=in&part=banner&owned=banner:abyssal-crown&banner=abyssal-crown', vapours: 'screen=profile&as=guest&part=vapour', colours: 'screen=profile&as=in&part=colour',
  shop: 'screen=shop&as=in', 'shop of a guest': 'screen=shop&as=guest&tab=skin&see=skin:prismatic', 'shop without a line': 'screen=shop&as=lost&tab=vapour', 'banners in the shop': 'screen=shop&as=in&tab=banner&see=banner:stormcrown-sovereign&owned=banner:cinder-maw',
  'a set': 'screen=shop&as=in&coins=12000&see=set:circuit&owned=vapour:neon', 'sure to buy': 'screen=shop&as=in&coins=12000&tab=crest&see=crest:valkyrie&sure', 'scarves that are mine': 'screen=shop&as=in&tab=scarf&owned=all', purse: 'screen=shop&as=in&tab=books&coins=12345&owned=skin:sugar,vapour:neon&flown',
  friends: 'screen=title&all&as=in&crew=list', 'thirty friends': 'screen=title&all&as=in&crew=list&friends=30&who=3&long', requests: 'screen=title&all&as=in&crew=asks&invites=2&asks=3', 'adding friends': 'screen=title&all&as=in&crew=add&seek=ly', 'no friends': 'screen=title&all&as=in&crew=list&friends=0&asks=0&asking=0', 'friends of a guest': 'screen=title&all&as=guest&crew=list',
  'an invitation': 'screen=title&all&as=in&knock=invite&long', 'three cards': 'screen=results&as=in&said=placed&knock=friend,asked,party', 'a card in the shop': 'screen=shop&as=in&knock=invite',
};
async function tidy(p, where, only = '') {
  for (const [name, query] of Object.entries(LOOKS).filter(([look]) => look.includes(only))) {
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
    const { wardrobe, avatar, camera, state } = game, box = document.querySelector('.dresser .showcase-room').getBoundingClientRect(), v = avatar.object3D.position.clone().project(camera);
    return { open: wardrobe.open, x: (v.x + 1) / 2 * innerWidth - box.x - box.width / 2, y: (1 - v.y) / 2 * innerHeight - box.y - box.height / 2, s: state.run.s, clock: state.run.clock };
  });
  check('the courier stands in the free part of the screen while the flight waits', room.open && Math.abs(room.x) < 40 && Math.abs(room.y) < 60 && room.s >= flying.s, room);
  await p.shot('real-profile');
  await page.click('[data-wear="gilded"]');
  await page.click('.tabs [data-tab="look"]');
  await page.click('.part[data-id="scarf"]');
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

const jobs = [], groups = args.length ? args : ['profile', 'shop', 'friends', 'news', 'board', 'results', 'touch', 'tidy'], known = { profile, shop, friends, news, board, results, touch, real: game };
for (const name of groups) {
  const [group, size, only] = name.split(':');
  if (group === 'tidy') jobs.push(...(size ? [size] : Object.keys(SIZES)).map((where) => [`tidy:${where}`, (p) => tidy(p, where, only)]));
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
