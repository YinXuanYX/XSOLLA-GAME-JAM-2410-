// Plays the race screens the way a person does and checks what they would see.
// NO_HMR=1 npx vite --port 3118 --strictPort, then: node dev/race.check.mjs [keys] [chat] [touch] [hud] [tidy]
// No group means all of them. `tidy:desk` checks one screen size, so sizes can run side by side:
// for size in desk 720p wide landscape portrait short small tablet tabletTall; do node dev/race.check.mjs tidy:$size & done; wait
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const base = process.env.URL || 'http://localhost:3118', groups = process.argv.slice(2), wants = (name) => !groups.length || groups.includes(name);
const chrome = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DESK = [1600, 900], PHONES = { landscape: [844, 390], portrait: [390, 844], short: [667, 320], small: [360, 616], tablet: [1180, 820], tabletTall: [820, 1180] };
const SIZES = { desk: [DESK, false], '720p': [[1280, 720], false], wide: [[2560, 1080], false], ...Object.fromEntries(Object.entries(PHONES).map(([name, size]) => [name, [size, true]])) };
const GROUPS = ['keys', 'chat', 'tidy', 'touch', 'hud', ...Object.keys(SIZES).map((name) => `tidy:${name}`)], unknown = groups.filter((name) => !GROUPS.includes(name));
if (unknown.length) { console.log(`no group ${unknown.join(', ')}. There are ${GROUPS.join(', ')}`); process.exit(2); }

let passes = 0, failures = 0;
const check = (name, ok, detail) => { if (ok) passes++; else { failures++; console.log(`FAIL ${name}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`); } };

const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--mute-audio'] });
const page = await browser.newPage(), cdp = await page.createCDPSession();
page.on('pageerror', (e) => check(`no page errors`, false, e.message));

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
const screen = () => page.evaluate(() => document.querySelector('.soar-ui').dataset.screen);
const typed = () => page.evaluate(() => document.querySelector('.chat input').value);
const typing = () => page.evaluate(() => document.activeElement === document.querySelector('.chat input'));
// The chat lines on screen, each as `name: text`.
const lines = () => page.evaluate(() => [...document.querySelectorAll('.chat-log li[data-from]')].filter((n) => n.checkVisibility({ visibilityProperty: true })).map((n) => `${n.querySelector('b').textContent}: ${[...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.data).join('').trim()}`));
const sayAs = (id, text) => page.evaluate((i, t) => preview.say(i, t), id, text);
const tap = async (selector) => {
  const at = await page.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, selector);
  await page.touchscreen.tap(at.x, at.y);
  await wait(80);
};

// Walks everywhere the arrow keys lead from here and returns the buttons on screen they never get to.
const unreached = () => page.evaluate(() => {
  const act = (n) => [n.dataset.act ?? n.name, n.dataset.map ?? (n.dataset.rule && `${n.dataset.rule} ${n.dataset.level}`) ?? n.dataset.emote ?? ''].join(' ').trim(), seen = new Set([document.activeElement]), lost = [];
  for (const from of seen) for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    from.focus();
    from.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
    const now = document.activeElement;
    if (!now.checkVisibility({ visibilityProperty: true }) || !now.closest('.is-focus')) lost.push(`${code} from ${act(from)}`);
    else seen.add(now);
  }
  const all = [...document.querySelectorAll('.lobby button, .chat :is(button, input)')].filter((n) => n.checkVisibility({ visibilityProperty: true }) && n.getClientRects().length && !n.closest('.chat-log'));
  return { count: all.length, lost, missed: all.filter((n) => !seen.has(n)).map(act) };
});

async function keys() {
  await open('screen=title');
  const menu = await page.evaluate(() => [...document.querySelectorAll('.menu .main')].filter((n) => n.checkVisibility({ visibilityProperty: true })).map((n) => [n.querySelector('.main-name').textContent, Boolean(n.querySelector('.main-soon'))]));
  check('the title has five entries and says which are not ready', JSON.stringify(menu) === JSON.stringify([['Play', false], ['Ranked', true], ['Custom lobby', false], ['Profile', false], ['Shop', true]]), menu);
  const entry = () => page.evaluate(() => document.activeElement.querySelector?.('.main-name')?.textContent), view = () => page.evaluate(() => document.querySelector('.menu').dataset.view);
  check('Play has the focus', await entry() === 'Play');
  await page.mouse.click(DESK[0] * 0.62, DESK[1] * 0.45);
  await press('KeyR');
  check('a click on the sky or R goes nowhere', await view() === 'title' && !(await seen('.race-home')) && !(await seen('.course')) && (await page.evaluate(() => preview.log.length)) === 0);
  for (const [key, name] of [['Digit2', 'Ranked'], ['Digit5', 'Shop']]) {
    await press(key);
    const line = await text('.main-line');
    check(`${key} goes to ${name}, which stays on the title and says why`, await entry() === name && await view() === 'title' && await screen() === 'menu' && await seen('.main-line') && /still being built/.test(line), { entry: await entry(), line });
    await press('Enter');
    await page.click(`.main[data-main="${Number(key.at(-1)) - 1}"]`);
    check(`Enter and a click on ${name} go nowhere either`, await view() === 'title' && (await page.evaluate(() => preview.log.length)) === 0);
  }
  await press('Digit1');
  check('1 opens the courses', await view() === 'courses' && await seen('.course'));
  await press('Escape');
  check('Esc comes back to Play', await view() === 'title' && await entry() === 'Play');
  const walked = [await entry()];
  for (let i = 0; i < 4; i++) { await press('ArrowDown'); walked.push(await entry()); }
  check('arrows walk the entries in order', walked.join() === 'Play,Ranked,Custom lobby,Profile,Shop', walked);
  await press('Digit3');
  check('3 opens the custom lobby', await seen('.race-home') && (await reports('open')).length === 1);
  check('Create has the focus', (await focused()).act === 'race-create' && (await focused()).marked);
  await press('Escape');
  await wait(400);
  check('Esc goes back to the entry it came from', !(await seen('.race-home')) && (await reports('close')).length === 1 && await entry() === 'Custom lobby');
  await press('Enter');
  check('Enter opens it too', await seen('.race-home') && (await reports('open')).length === 2);

  await page.click('[name="name"]');
  await page.keyboard.type('Wasd <b>R</b> 12345678');
  check('letters go into the name, not the menu', await page.evaluate(() => document.activeElement.name === 'name'));
  await press('Enter');
  const [profile] = (await reports('profile')).slice(-1);
  check('the name is cleaned and reported', profile?.name === 'Wasd bRb' || (profile?.name.length <= 14 && !/[<>]/.test(profile.name)), profile);
  check('Enter in the name leads to Create', (await focused()).act === 'race-create');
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
    data.setData('text', 'https://soar.example/?room=KITE');
    input.value = '';
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  check('a pasted invite link joins its room', (await reports('join')).at(-1).code === 'KITE');
  await wait(600);
  check('and the lobby opens', await screen() === 'lobby');
  await open('screen=home&code=KITE&error');
  check('with a code filled in Join has the focus', (await focused()).act === 'race-join');
  for (const [door, action] of [['.door-create', 'create'], ['.door-quick', 'quick']]) {
    await open('screen=home');
    await page.click(door);
    await wait(700);
    check(`${door} opens a lobby`, (await reports(action)).length === 1 && await screen() === 'lobby');
  }

  await open('screen=lobby&fresh&solo&private');
  check('the first map has the focus', (await focused()).map === '5');
  const wall = await page.evaluate(() => [...document.querySelectorAll('.map')].map((n) => { const r = n.getBoundingClientRect(); return { map: n.dataset.map, x: r.x, y: r.y }; })), beside = wall[1], under = wall.find((m) => m.y > beside.y + 1 && Math.abs(m.x - beside.x) < beside.x - wall[0].x);
  await press('ArrowRight');
  check('right goes to the map beside it', (await focused()).map === beside.map, await focused());
  await press('ArrowDown');
  check('down goes to the map below', (await focused()).map === under.map, await focused());
  await page.focus('.map[data-map="2"]');
  await press('Enter');
  check('Enter votes for it', (await reports('vote'))[0]?.map === 2 && await seen('.map[data-map="2"] .map-votes .chip'));
  check('my vote is marked with words, not only colour', (await text('.map[data-map="2"]')).includes('Your vote'));
  check('the leader is named', (await text('.map[data-map="2"]')).includes('Leading'));
  await page.evaluate(() => { preview.people[0].vote = 5; preview.send(); });
  check('a level vote is called a tie', (await text('.map[data-map="5"]')).includes('Tied'));
  check('new votes do not move the focus', (await focused()).map === '2');
  await page.evaluate(() => { preview.people[0].vote = null; preview.send(); });
  await page.focus('.map[data-map="random"]');
  await press('Enter');
  check('Enter on Random votes random and shows chip, Your vote, and Leading',
    (await reports('vote')).at(-1)?.map === 'random'
    && await seen('.map[data-map="random"] .map-votes .chip')
    && (await text('.map[data-map="random"]')).includes('Your vote')
    && (await text('.map[data-map="random"]')).includes('Leading'),
    { vote: (await reports('vote')).at(-1), text: await text('.map[data-map="random"]') });
  await press('Enter');
  check('a second Enter on Random takes the vote back',
    (await reports('vote')).at(-1)?.map === null
    && !(await seen('.map[data-map="random"] .map-votes .chip')),
    (await reports('vote')).at(-1));
  const lobby = () => page.evaluate(() => {
    const go = [...document.querySelectorAll('.lobby button')].filter((n) => n.checkVisibility({ visibilityProperty: true }) && /^(ready|start)/i.test(n.querySelector('span')?.textContent ?? ''));
    return { buttons: go.map((n) => n.querySelector('span').textContent), on: go[0]?.getAttribute('aria-pressed') === 'true', says: document.querySelector('.when-text').textContent };
  });
  let now = await lobby();
  check('a guest has one button, and it gets ready', now.buttons.join() === 'Ready up' && !now.on && now.says === 'Vote, then ready up', now);
  await press('KeyR');
  now = await lobby();
  check('R gets ready', (await reports('ready'))[0]?.on === true && now.on && now.buttons.join() === 'Ready', now);
  check('then it says who starts the race', now.says === 'Mika starts the race', now);
  await press('KeyR');
  check('R again takes it back', (await reports('ready'))[1]?.on === false && !(await lobby()).on);
  await page.click('.lobby [data-act="race-go"]');
  check('the button does the same as R', (await reports('ready'))[2]?.on === true && (await reports('start')).length === 0);
  await press('Digit2');
  check('2 sends the second emote', (await reports('emote'))[0]?.index === 1);
  let walk = await unreached();
  check('arrows reach every button a guest has', walk.count > 12 && !walk.missed.length && !walk.lost.length, walk);
  await page.evaluate(() => { preview.people.splice(5); preview.people[0].bot = true; preview.send(); });
  await wait(450);
  check('everyone in the list shows their helmet, in the box an open seat has', await page.evaluate(() => {
    const box = (n) => { const r = n.getBoundingClientRect(); return [r.width, r.height]; }, [w, h] = box(document.querySelector('.seat.is-free .chip'));
    return [...document.querySelectorAll('.seat:not(.is-free)')].every((n) => { const [a, b] = box(n.querySelector('.chip .face')); return Math.abs(b - h) < 1 && a <= w + 1; });
  }));
  const seats = await page.evaluate(() => [...document.querySelectorAll('.seats .seat')].filter((n) => n.checkVisibility({ visibilityProperty: true })).sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y).map((n) => n.querySelector('.seat-name').textContent));
  check('people come first, then bots, then open seats', seats.join() === 'Swift Heron,Juno,Pip,Mika,Captain Gust,Open seat,Open seat,Open seat' && /3 of 8/.test(await text('.who-count')), seats);

  await open('screen=lobby&fresh&solo&private&host');
  now = await lobby();
  check('the host has one button, and it starts the race', now.buttons.join() === 'Start race' && now.says === 'Waiting for Juno', now);
  walk = await unreached();
  check('arrows reach every button the host has', walk.count > 16 && !walk.missed.length && !walk.lost.length, walk);
  await page.evaluate(() => { for (const at of ['items', 'assist', 'items']) document.querySelector(`[data-rule="${at}"] [aria-checked="false"]`).click(); });
  const allowed = await reports('allow');
  check('the host switches power-ups and aim assist', JSON.stringify(allowed) === JSON.stringify([{ what: 'items', on: false }, { what: 'assist', on: false }, { what: 'items', on: true }]), allowed);
  await page.evaluate(() => { document.querySelector('[data-rule="bots"] [data-level="hard"]').focus(); preview.room.host = 1; preview.send(); });
  await wait(60);
  check('losing the host seat does not lose the focus', (await focused()).shown && (await focused()).marked, await focused());
  check('and the button turns into the one of a guest', (await lobby()).buttons.join() === 'Ready up');
  await page.evaluate(() => { preview.room.host = 2; preview.send(); });
  await press('KeyR');
  check('a press just as the button changes does nothing', (await reports('start')).length === 0 && (await reports('ready')).length === 0 && await screen() === 'lobby');
  await wait(1600);
  await press('KeyR');
  check('R starts the race for the host', (await reports('start')).length === 1 && (await reports('ready')).length === 0 && await screen() === 'stage');
  await open('screen=lobby&host');
  check('in an open lobby nobody starts it, the clock does', (await lobby()).buttons.join() === 'Ready up' && (await lobby()).says === 'Race starts in');

  await open('screen=lobby');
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
  await open('screen=lobby&fresh&solo&private');
  await page.evaluate(() => {
    preview.people.forEach((p) => { p.vote = 'random'; });
    preview.room.map = 7;
    preview.room.tied = [5, 6, 7, 8, 9, 1, 2, 3];
    preview.go('draw', 0);
  });
  await wait(120);
  check('a random win says Random map draw and spins the reel', await text('.stage-why') === 'Random map draw' && await seen('.reel'), await text('.stage-why'));
  await page.evaluate(() => {
    preview.people.forEach((p, i) => { p.vote = i === 0 ? 5 : i === 1 ? 'random' : null; });
    preview.room.round++;
    preview.room.map = 5;
    preview.room.tied = [5, 6, 7, 8, 9, 1, 2, 3];
    preview.go('draw', 0);
  });
  await wait(120);
  check('a tie with random names the map and Random', await text('.stage-why') === 'A tie between Neon Meridian and Random', await text('.stage-why'));
  await page.evaluate(() => {
    preview.people.forEach((p, i) => { p.vote = i === 0 ? 5 : i === 1 ? 6 : i === 2 ? 'random' : null; });
    preview.room.round++;
    preview.room.map = 6;
    preview.room.tied = [5, 6, 7, 8, 9, 1, 2, 3];
    preview.go('draw', 0);
  });
  await wait(120);
  check('a three-way tie with random says picks', await text('.stage-why') === 'A tie between 3 picks', await text('.stage-why'));

  await open('screen=results&at=0');
  await wait(1900);
  const order = () => page.evaluate((s) => [...document.querySelectorAll(s)].sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y).map((n) => n.innerText.replace(/\s+/g, ' ').trim()), '.table-cup .tr');
  check('the cup table starts with the points from before', (await order())[0].endsWith('18'), await order());
  await wait(4600);
  check('the points land and the table sorts itself', (await order())[0].endsWith('28') && (await order())[3].includes('Captain Gust'), await order());
  check('whoever did not finish has DNF for a time', /DNF/.test(await text('.table-race .trs')));
  check('it says what the clock runs down to', await text('.table .when-text') === 'Lobby opens in');
  check('and offers to go on', await text('.table-next span') === 'Continue' && await seen('.table-next'));
  await press('KeyR');
  check('R goes on and waits for the others', (await reports('ready'))[0]?.on === true && await text('.table-next span') === 'Waiting for the others');
  await open('screen=cup&mine');
  check('a cup win is said out loud', await text('.champ-over') === 'You win the cup' && await seen('.champ-name'));
  await page.evaluate(() => { preview.room.round++; preview.go('lobby'); });
  await wait(60);
  check('the lobby comes back by itself', await screen() === 'lobby');
}

// Every visible word sits inside the safe area and clear of all others, and every button takes a finger.
const audit = (insets, touch) => page.evaluate(({ left = 0, right = 0, top = 0, bottom = 0 }, touch) => {
  const bad = [], leaves = [], root = document.querySelector('.soar-ui'), shown = (n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent.trim(), node = walk.currentNode.parentElement;
    if (!text || !shown(node) || node.closest('.veil, svg, .plates, .runners, .scraps, .lock, .tr-place')) continue;
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    // Lines that scrolled out of the chat are not on screen.
    const log = node.closest('.chat-log')?.getBoundingClientRect();
    const clip = node.getBoundingClientRect(), clips = getComputedStyle(node).overflow !== 'visible';
    for (const r of range.getClientRects()) {
      if (r.width < 1 || (log && (r.bottom > log.bottom + 1 || r.top < log.top - 1))) continue;
      // A line's box is taller than its letters, most of all in huge type.
      const box = { left: clips ? Math.max(r.left, clip.left) : r.left, right: clips ? Math.min(r.right, clip.right) : r.right, top: r.top + r.height * 0.22, bottom: r.bottom - r.height * 0.16 };
      leaves.push({ text, node, box, height: box.bottom - box.top });
      if (box.left < left - 2 || box.right > innerWidth - right + 2 || box.top < top - 4 || box.bottom > innerHeight - bottom + 4) bad.push(`"${text}" leaves the safe area`);
    }
  }
  // On a small screen the open chat is a sheet over the rest. That only counts where it is solid and on top everywhere.
  const chat = root.querySelector('.chat'), at = chat.getBoundingClientRect(), spots = [0.02, 0.25, 0.5, 0.75, 0.98];
  const sheet = shown(chat) && /^rgb\(/.test(getComputedStyle(chat).backgroundColor) && spots.every((x) => spots.every((y) => chat.contains(document.elementFromPoint(at.x + at.width * x, at.y + at.height * y))));
  leaves.forEach((a, i) => leaves.slice(i + 1).forEach((b) => {
    if (a.node === b.node || (sheet && chat.contains(a.node) !== chat.contains(b.node))) return;
    const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
    if (x > 3 && y > Math.min(a.height, b.height) * 0.4) bad.push(`"${a.text}" covers "${b.text}"`);
  }));
  if (touch) {
    for (const b of root.querySelectorAll('button, .field')) {
      if (!shown(b) || b.closest('[inert]')) continue;
      const r = b.getBoundingClientRect();
      if (r.height < 43.5 || r.width < 43.5) bad.push(`"${b.textContent.trim() || b.ariaLabel || b.querySelector('input')?.ariaLabel}" is only ${Math.round(r.width)} by ${Math.round(r.height)}`);
    }
    for (const k of root.querySelectorAll('kbd')) if (shown(k)) bad.push(`shows the key ${k.textContent}`);
  }
  return [...new Set(bad)];
}, insets, touch);

// A slow computer can still be sliding a screen in. Its short entrances have to end before anything is measured.
const settle = () => page.evaluate(() => Promise.race([
  new Promise((done) => setTimeout(done, 2500)),
  Promise.allSettled(document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().endTime < 2000).map((a) => a.finished)),
]).then(() => {}));

async function tidy() {
  const looks = {
    title: 'screen=title', home: 'screen=home&code=KIT', 'home error': 'screen=home&error',
    lobby: 'screen=lobby&private&host&hold', 'lobby untimed': 'screen=lobby&private&host&solo&players=2', 'lobby as a guest': 'screen=lobby&private&solo&hold', 'lobby open': 'screen=lobby&hold', 'lobby long names': 'screen=lobby&long&private&hold',
    'lobby chat': 'screen=lobby&private&host&hold&chat=8&talk', load: 'screen=load&hold', 'load chat': 'screen=load&hold&chat=8&talk', won: 'screen=draw&at=2&hold', results: 'screen=results&at=2.4&hold', cup: 'screen=cup&hold', pause: 'screen=pause', watch: 'screen=race&at=30&watch&empty', race: 'screen=race&at=30', 'race chat': 'screen=race&at=30&chat=8&talk',
  };
  const picked = wants('tidy') ? Object.keys(SIZES) : Object.keys(SIZES).filter((name) => groups.includes(`tidy:${name}`));
  for (const where of picked) for (const [name, query] of Object.entries(looks)) {
    const [size, touch] = SIZES[where], insets = await open(query, size, touch);
    if (['results', 'cup'].includes(name)) await wait(1500);
    await settle();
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
    await open('screen=race&at=30&bare', size, true);
    check(`without power-ups there is no item button on ${where}`, !(await seen('.touch [data-control="item"]')) && await seen('.touch [data-control="burst"]'));
    await open('screen=lobby&private&host&hold', size, true);
    for (const on of [false, true]) {
      await tap(where.startsWith('tablet') ? '.rule[data-rule="assist"] [aria-checked="false"]' : '.rule[data-rule="assist"] [aria-checked="true"]');
      check(`a tap turns aim assist ${on ? 'on' : 'off'} on ${where}`, (await reports('allow')).at(-1)?.on === on && await text('.rule[data-rule="assist"] b') === (on ? 'On' : 'Off') || where.startsWith('tablet') && (await reports('allow')).at(-1)?.on === on, await reports('allow'));
    }
    await open('screen=race&at=30', size, true);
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

// What reaches the game's own key handling. It leaves alone whatever the UI has used up.
const listen = () => page.evaluate(() => {
  window.reached = [];
  for (const type of ['keydown', 'keyup']) addEventListener(type, (e) => { if (!e.defaultPrevented) reached.push(`${type} ${e.code}`); });
});
const reached = (type) => page.evaluate((t) => reached.splice(0).filter((k) => k.startsWith(t)).map((k) => k.split(' ')[1]), type);

async function chat() {
  await open('screen=lobby&private&solo&fresh&chat=0');
  check('an empty chat says what it is for', /Say hello/.test(await text('.chat-empty')) && await seen('.chat-empty'));
  await press('KeyT');
  check('T opens the chat and is not typed', await typing() && await typed() === '');
  await page.keyboard.type('r1t w5 ASD');
  await press('ArrowLeft', 'ArrowRight', 'Space');
  check('letters and numbers are only text', await typed() === 'r1t w5 ASD ' && await typing(), await typed());
  check('nobody got ready, voted, sent an emote or left', (await page.evaluate(() => preview.log.length)) === 0, await page.evaluate(() => preview.log));
  await press('Enter');
  check('Enter sends the line', (await reports('chat'))[0]?.text === 'r1t w5 ASD' && (await lines()).join() === 'Swift Heron: r1t w5 ASD', await lines());
  check('in the lobby the chat stays open for the next one', await typing() && await typed() === '' && await seen('.chat-log'));
  check('the hint about an empty chat is gone', !(await seen('.chat-empty')));
  await press('Enter');
  check('an empty line sends nothing', (await reports('chat')).length === 1 && await typing());
  await page.keyboard.type('half a li');
  await press('Escape');
  check('Esc leaves the field, not the lobby', !(await typing()) && await screen() === 'lobby' && (await reports('leave')).length === 0 && !/again/.test(await text('.lobby [data-act="race-leave"]')), await focused());
  check('the focus is back on the lobby and shows', (await focused()).act?.startsWith('race-') && (await focused()).shown && (await focused()).marked, await focused());
  check('the half written line stays', await typed() === 'half a li');
  await press('KeyR');
  check('and R gets ready again', (await reports('ready'))[0]?.on === true && await typed() === 'half a li', await typed());

  await open('screen=lobby&private&solo&chat=0');
  await press('KeyT');
  await page.keyboard.type('<img src=x onerror=window.hacked=1>');
  await press('Enter');
  await page.evaluate(() => { preview.people[0].name = '<img src=x onerror=window.hacked=2>'; preview.say(1, '<b>bold</b><script>window.hacked=3</script>'); });
  await wait(300);
  check('a line and a name are only ever text', await page.evaluate(() => !window.hacked && !document.querySelector('.chat-log :is(img, script, li > b > *)')) && (await lines()).join() === 'Swift Heron: <img src=x onerror=window.hacked=1>,<img src=x onerror=window.hacked=2>: <b>bold</b><script>window.hacked=3</script>', await lines());

  await open('screen=lobby&chat=2');
  await press('KeyT');
  await page.keyboard.type('good lu');
  for (const phase of ['draw', 'load']) {
    await page.evaluate((p) => preview.go(p), phase);
    await wait(80);
    check(`the line being written lives through ${phase}`, await typing() && await typed() === 'good lu' && await seen('.chat input'), await typed());
  }
  await page.keyboard.type('ck');
  await press('Enter');
  check('and can be finished there', (await reports('chat'))[0]?.text === 'good luck' && (await lines()).at(-1) === 'Swift Heron: good luck');

  for (const [name, pause] of [['a line being written closes when the race starts', 0], ['a field left open closes when the race starts', 2200]]) {
    await open('screen=load&chat=0');
    await listen();
    await press('KeyT');
    await page.keyboard.type('wait f');
    await wait(pause);
    await page.evaluate(() => preview.go('grid'));
    await wait(80);
    check(name, await screen() === 'game' && !(await typing()) && !(await seen('.chat input')), { typing: await typing(), screen: await screen() });
    await reached('');
    await page.keyboard.type('w');
    const flown = await reached('keydown');
    check(`${name}, and keys go to the game while keeping the draft`, flown.join() === 'KeyW' && await typed() === 'wait f', { flown, typed: await typed() });
  }

  await open('screen=grid&hold&chat=0');
  await listen();
  await press('KeyT');
  await page.keyboard.type('glhf');
  check('chat opened during the countdown is open', await typing() && await seen('.chat input') && await typed() === 'glhf');
  await page.evaluate(() => preview.ui.race.count(0));
  await wait(80);
  check('it closes on GO and keeps the draft', await screen() === 'game' && !(await typing()) && !(await seen('.chat input')) && await typed() === 'glhf', { typing: await typing(), typed: await typed() });
  await reached('');
  await page.keyboard.type('w');
  check('and flight keys reach the game', (await reached('keydown')).join() === 'KeyW' && await typed() === 'glhf', await typed());
  // The server says that the race is on a moment after GO, when someone may be typing again.
  await press('KeyT');
  await page.keyboard.type(' a');
  await page.evaluate(() => preview.go('race'));
  await page.keyboard.type('ll');
  check('a line begun after GO is not cut off', await typing() && await typed() === 'glhf all', { typing: await typing(), typed: await typed() });

  await open('screen=race&at=30&chat=0');
  await listen();
  await press('KeyT');
  check('T opens the chat in a race', await typing() && await typed() === '');
  await reached('');
  await page.keyboard.type('wasd WASD cfr 123');
  await press('Space', 'ArrowUp', 'ArrowLeft', 'Tab');
  let got = await reached('keydown');
  check('nothing typed in a race reaches the game', !got.length && await typing() && await typed() === 'wasd WASD cfr 123 ', { got, typed: await typed() });
  check('and no emote or item goes out', (await reports('emote')).length === 0 && (await reports('press')).length === 0);
  await press('Enter');
  check('Enter sends and closes', (await reports('chat')).length === 1 && !(await typing()) && !(await seen('.chat input')) && await screen() === 'game');
  check('the line is there to read', (await lines()).length === 1 && await seen('.chat-log'));
  await reached('');
  await press('KeyW', 'Space', 'KeyC');
  got = await reached('keydown');
  check('the keys are back with the game', got.join() === 'KeyW,Space,KeyC', got);
  await press('Digit1');
  check('and 1 is an emote again', (await reports('emote'))[0]?.index === 0);
  await press('Enter');
  check('Enter opens it in a race too', await typing());
  await press('Enter');
  check('Enter on an empty line closes it and sends nothing', !(await typing()) && (await reports('chat')).length === 1);
  await page.keyboard.down('KeyW');
  await press('KeyT');
  await reached('');
  await page.keyboard.up('KeyW');
  got = await reached('keyup');
  check('letting go of a held key still reaches the game', got.includes('KeyW'), got);
  await page.keyboard.type('later');
  await press('Escape');
  check('Esc ends the typing, not the race', !(await typing()) && await screen() === 'game' && (await reports('leave')).length === 0 && (await reports('press')).length === 0);
  await press('KeyT');
  check('what was written is still there', await typed() === 'later' && await typing());

  await open('screen=results&chat=3');
  await press('KeyT');
  await page.keyboard.type('gg r1');
  await press('Enter');
  check('the results have the chat too', (await reports('chat'))[0]?.text === 'gg r1' && (await reports('ready')).length === 0 && (await reports('emote')).length === 0 && (await lines()).at(-1) === 'Swift Heron: gg r1');

  await open('screen=lobby&chat=5');
  const before = await lines(), mikas = before.filter((l) => l.startsWith('Mika:'));
  const point = await page.evaluate(() => { const r = document.querySelector('.chat-log li[data-from="1"]').getBoundingClientRect(); return { x: r.x + 20, y: r.y + r.height / 2 }; });
  await page.mouse.move(point.x, point.y);
  await wait(250);
  check('pointing at a line offers to mute its writer', await seen('.chat-log li[data-from="1"] [data-act="chat-mute"]'));
  check('nobody can mute themselves', !(await page.evaluate(() => document.querySelector('.chat-log .is-me [data-act="chat-mute"]'))));
  await page.click('.chat-log li[data-from="1"] [data-act="chat-mute"]');
  await sayAs(1, 'can you hear me');
  await sayAs(3, 'I can');
  await wait(80);
  check('mute hides that person and nobody else', mikas.length > 0 && (await lines()).join() === [...before.filter((l) => !l.startsWith('Mika:')), 'Juno: I can'].join(), await lines());
  check('the chat says who is muted', /You muted Mika/.test(await text('.chat-log')));
  await page.click('.chat-log [data-act="chat-unmute"]');
  await sayAs(1, 'and now');
  await wait(80);
  const after = await lines();
  check('Undo brings the lines back, with what was said in between', [...mikas, 'Mika: can you hear me'].every((l) => after.filter((x) => x === l).length === 1) && after.at(-1) === 'Mika: and now' && !/You muted/.test(await text('.chat-log')), after);

  await open('screen=lobby&chat=0', PHONES.portrait, true);
  await page.evaluate(() => { preview.say(3, 'fine words'); preview.say(1, 'rude words'); preview.ui.race.chat.mute(1, 'Mika'); });
  check('the chat button on a phone forgets a muted line too', await text('.chat-last') === 'Juno: fine words', await text('.chat-last'));

  await open('screen=lobby&chat=0');
  await page.evaluate(() => {
    const line = (n) => ({ n, id: 1, name: 'Mika', color: 3, text: `line ${n}` });
    preview.ui.race.say([1, 2, 3].map(line));
    preview.ui.race.say([1, 2, 3, 4].map(line));
    preview.ui.race.say([line(4)]);
  });
  check('lines that come again after a reconnect show once', (await lines()).join() === [1, 2, 3, 4].map((n) => `Mika: line ${n}`).join(), await lines());

  await open('screen=lobby&chat=0');
  await press('KeyT');
  for (let i = 1; i <= 6; i++) { await page.keyboard.type(`fast ${i}`); await press('Enter'); }
  check('the sixth fast line is held back', (await reports('chat')).length === 5 && (await lines()).length === 5, await lines());
  check('it says why and keeps the line', /too fast/.test(await text('.chat-note')) && await seen('.chat-note') && await typed() === 'fast 6', { note: await text('.chat-note'), typed: await typed() });

  await open('screen=lobby&chat=0');
  await page.keyboard.down('KeyT');
  await page.keyboard.down('KeyT');
  await page.keyboard.down('KeyT');
  await page.keyboard.up('KeyT');
  check('holding T writes nothing', await typing() && await typed() === '', await typed());
  await page.keyboard.type('one more');
  await press('Enter');
  await page.evaluate(() => preview.ui.race.hush('one more'));
  check('a line the room refused comes back with the reason', await typed() === 'one more' && /too fast/.test(await text('.chat-note')) && await seen('.chat-note'));

  await open('screen=lobby&private&solo&chat=0');
  const news = () => page.evaluate(() => [...document.querySelectorAll('.chat-news')].map((n) => n.textContent));
  await page.evaluate(() => {
    const [mika] = preview.people;
    for (let i = 0; i < 3; i++) { preview.people.shift(); preview.send(); preview.people.unshift(mika); preview.send(); }
  });
  check('coming and going is one line of news, not many', (await news()).join() === 'Mika joined', await news());
  await page.evaluate(() => { preview.people.shift(); preview.room.host = 2; preview.send(); });
  check('the chat says who is host now', (await news()).slice(-2).join() === 'Mika left,You are the host now', await news());

  await open('screen=lobby&chat=0');
  await press('KeyT');
  await page.keyboard.type('x'.repeat(130));
  await press('Enter');
  check('a line is 120 letters at most', (await reports('chat'))[0]?.text.length === 120);

  await open('screen=lobby&private&solo&chat=0', PHONES.portrait, true);
  check('on a phone the lobby shows a button for the chat', await seen('.chat-open') && !(await seen('.chat input')));
  await sayAs(1, 'anyone here');
  await wait(80);
  check('it counts what you have not read', await text('.chat-unread') === '1', await text('.chat-unread'));
  check('and shows the newest line', /Mika: anyone here/.test(await text('.chat-open')), await text('.chat-open'));
  await tap('.chat-open');
  check('a tap opens it without the keyboard', await seen('.chat input') && !(await typing()) && (await lines()).at(-1) === 'Mika: anyone here');
  await tap('.chat input');
  check('a tap on the field starts typing', await typing());
  await page.keyboard.type('here');
  await tap('[data-act="chat-send"]');
  check('Send sends', (await reports('chat'))[0]?.text === 'here' && await typed() === '');
  await tap('.chat-close');
  check('Close gives the lobby back', !(await seen('.chat input')) && await seen('.lobby .slab') && await screen() === 'lobby' && !(await text('.chat-unread')));

  await open('screen=lobby&private&solo&chat=0', PHONES.portrait, true);
  await tap('.chat-open');
  await tap('.chat input');
  await page.keyboard.type('pick canyon');
  check('a covering chat sheet is open in lobby on a phone', await seen('.chat input') && await typing() && await typed() === 'pick canyon');
  await page.evaluate(() => preview.go('draw'));
  await wait(80);
  check('entering the draw closes a covering chat sheet and keeps the draft', await screen() === 'stage' && !(await seen('.chat input')) && !(await typing()) && await typed() === 'pick canyon', { screen: await screen(), input: await seen('.chat input'), typing: await typing(), typed: await typed() });

  await open('screen=race&at=30&chat=0', PHONES.landscape, true);
  await tap('.touch [data-control="restart"]');
  await tap('.tray [data-act="chat-open"]');
  await wait(300);
  check('in a race the emote tray opens the chat, ready to type', await typing() && !(await seen('.tray')), { typing: await typing(), tray: await seen('.tray') });
  await page.touchscreen.tap(PHONES.landscape[0] / 2, PHONES.landscape[1] * 0.6);
  await wait(80);
  check('a finger on the game goes back to flying', !(await typing()) && !(await seen('.chat input')));
}

async function hud() {
  await open('screen=race&at=30');
  await press('Digit6', 'KeyD');
  check('6 sends the last emote, D is left to the game', (await reports('emote'))[0]?.index === 5 && (await reports('watch')).length === 0);
  await page.evaluate(() => { preview.still = { ...preview.still, watching: 3, finished: true }; });
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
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
  for (const group of [keys, chat, tidy, touch, hud]) if (wants(group.name) || (group === tidy && groups.some((name) => name.startsWith('tidy:')))) await group();
} catch (e) { check('ran to the end', false, e.message); } finally { await browser.close(); }
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
