// Plays the race screens the way a person does and checks what they would see.
// NO_HMR=1 npx vite --port 3118 --strictPort, then: node dev/race.check.mjs [keys] [chat] [invite] [touch] [hud] [ranked] [tidy]
// No group means all of them. `tidy:desk` checks one screen size, so sizes can run side by side:
// for size in desk 720p wide window narrow landscape portrait short small tablet tabletTall; do node dev/race.check.mjs tidy:$size & done; wait
// CHROME_URL=http://127.0.0.1:9222 uses a browser that is running already. ONLY=ranked keeps `tidy` to the screens with that word.
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const base = process.env.URL || 'http://localhost:3118', groups = process.argv.slice(2), wants = (name) => !groups.length || groups.includes(name);
const chrome = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const DESK = [1600, 900], PHONES = { landscape: [844, 390], portrait: [390, 844], short: [667, 320], small: [360, 616], tablet: [1180, 820], tabletTall: [820, 1180] };
const SIZES = { desk: [DESK, false], '720p': [[1280, 720], false], wide: [[2560, 1080], false], window: [[1180, 664], false], narrow: [[960, 720], false], ...Object.fromEntries(Object.entries(PHONES).map(([name, size]) => [name, [size, true]])) };
const GROUPS = ['keys', 'chat', 'invite', 'tidy', 'touch', 'hud', 'ranked', ...Object.keys(SIZES).map((name) => `tidy:${name}`)], unknown = groups.filter((name) => !GROUPS.includes(name));
if (unknown.length) { console.log(`no group ${unknown.join(', ')}. There are ${GROUPS.join(', ')}`); process.exit(2); }

let passes = 0, failures = 0;
const check = (name, ok, detail) => { if (ok) passes++; else { failures++; console.log(`FAIL ${name}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`); } };

const borrowed = process.env.CHROME_URL, browser = borrowed ? await puppeteer.connect({ browserURL: borrowed }) : await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--mute-audio'] });
const page = await browser.newPage(), cdp = await page.createCDPSession();
page.on('pageerror', (e) => check(`no page errors`, false, String(e.stack ?? e.message).split('\n').slice(0, 6)));

// `query` belongs to dev/race.html, or with `ranked:` in front to dev/ranked.html.
async function open(query, [width, height] = DESK, touch = false) {
  const [where, options] = query.startsWith('ranked:') ? ['ranked', query.slice(7)] : ['race', query];
  await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
  const insets = !touch ? {} : width === 844 ? { left: 47, right: 47, bottom: 21, top: 0 } : height === 844 ? { left: 0, right: 0, bottom: 34, top: 47 } : {};
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
  await page.goto(`${base}/dev/${where}.html?${options}${touch ? '&input=touch' : ''}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await wait(450);
  return insets;
}
const press = async (...keys) => { for (const key of keys) await page.keyboard.press(key); await wait(60); };
const reports = (action) => page.evaluate((a) => preview.log.filter(([name]) => name === a).map(([, data]) => data ?? null), action);
const focused = () => page.evaluate(() => { const n = document.activeElement; return { act: n.dataset.act ?? n.name, map: n.dataset.map, shown: n.checkVisibility({ visibilityProperty: true }), marked: Boolean(n.closest('.is-focus')) }; });
const text = (selector) => page.evaluate((s) => document.querySelector(s)?.innerText.trim(), selector);
const seen = (selector) => page.evaluate((s) => Boolean(document.querySelector(s)?.checkVisibility({ visibilityProperty: true, opacityProperty: true })), selector);
// Waits until `selector` is on screen, which on a busy computer can take a while. Returns whether it came.
const comes = async (selector, ms = 4000) => { for (let t = 0; t < ms; t += 50) { if (await seen(selector)) return true; await wait(50); } return false; };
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
const unreached = (inside = '.lobby') => page.evaluate((inside) => {
  const act = (n) => [n.dataset.act ?? n.name, n.dataset.map ?? (n.dataset.rule && `${n.dataset.rule} ${n.dataset.level}`) ?? n.dataset.emote ?? ''].join(' ').trim(), seen = new Set([document.activeElement]), lost = [];
  for (const from of seen) for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    from.focus();
    from.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
    const now = document.activeElement;
    if (!now.checkVisibility({ visibilityProperty: true }) || !now.closest('.is-focus')) lost.push(`${code} from ${act(from)}`);
    else seen.add(now);
  }
  const all = [...document.querySelectorAll(`${inside} :is(button, input), .chat :is(button, input)`)].filter((n) => n.checkVisibility({ visibilityProperty: true }) && n.getClientRects().length && !n.closest('.chat-log'));
  return { count: all.length, lost, missed: all.filter((n) => !seen.has(n) && !n.disabled).map(act) };
}, inside);

async function keys() {
  await open('screen=title');
  const menu = await page.evaluate(() => [...document.querySelectorAll('.menu .main')].filter((n) => n.checkVisibility({ visibilityProperty: true })).map((n) => n.innerText.replace(/\s+/g, ' ').trim()));
  check('the title has five entries, and all of them lead somewhere', menu.join() === '1 Play,2 Ranked,3 Custom lobby,4 Profile,5 Shop', menu);
  const entry = () => page.evaluate(() => document.activeElement.querySelector?.('.main-name')?.textContent), view = () => page.evaluate(() => document.querySelector('.menu').dataset.view);
  check('Play has the focus', await entry() === 'Play');
  await page.mouse.click(DESK[0] * 0.62, DESK[1] * 0.45);
  await press('KeyR');
  check('a click on the sky or R goes nowhere', await view() === 'title' && !(await seen('.race-home')) && !(await seen('.course')) && (await page.evaluate(() => preview.log.length)) === 0);
  await press('Digit5');
  check('5 opens the shop', await comes('.shopper .good') && await view() === 'shop' && await screen() === 'menu');
  await press('Escape');
  await wait(300);
  check('Esc comes back to its entry, which says what is there', await view() === 'title' && await entry() === 'Shop' && (await text('.main-line')).length > 10, { entry: await entry(), line: await text('.main-line') });
  await press('ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowUp');
  await press('Digit1');
  check('1 opens the courses', await comes('.course') && await view() === 'courses');
  await press('ArrowRight');
  check('the course that is looked at opens behind them', (await reports('preview')).length === 1, await reports('preview'));
  await press('Escape');
  check('Esc comes back to Play', await view() === 'title' && await entry() === 'Play');
  const walked = [await entry()];
  for (let i = 0; i < 4; i++) { await press('ArrowDown'); walked.push(await entry()); }
  check('arrows walk the entries in order', walked.join() === 'Play,Ranked,Custom lobby,Profile,Shop', walked);
  await press('Digit2');
  check('2 asks for Ranked', (await reports('ranked')).length === 1 && await entry() === 'Ranked');
  await press('Digit3');
  await wait(400);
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
  check('a wrong code says so in words', /No lobby has that code/.test(await text('.find-error')), await text('.find-error'));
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

  // A seat has a number, and so has a course.
  await open('screen=lobby&players=5&as=in');
  const marks = await page.$$('.lobby button.bond');
  for (const mark of marks) { await mark.hover(); await wait(60); }
  check('pointing at whoever could be a friend opens no course behind the lobby', marks.length === 2 && (await focused()).act === 'befriend' && (await reports('preview')).length === 0, { marks: marks.length, ...await focused(), opened: await reports('preview') });

  // Taller than the desk, because the cards need the room to say who has voted.
  await open('screen=lobby&fresh&solo&private', [1600, 1100]);
  check('the first map has the focus', (await focused()).map === '5');
  const wall = await page.evaluate(() => [...document.querySelectorAll('.map')].map((n) => { const r = n.getBoundingClientRect(); return { map: n.dataset.map, x: r.x, y: r.y }; })), beside = wall[1], under = wall.find((m) => m.y > beside.y + 1 && Math.abs(m.x - beside.x) < beside.x - wall[0].x);
  await press('ArrowRight');
  check('right goes to the map beside it', (await focused()).map === beside.map, await focused());
  await press('ArrowDown');
  check('down goes to the map below', (await focused()).map === under.map, await focused());
  await page.focus('.map[data-map="2"]');
  await press('Enter');
  await wait(600);
  check('Enter votes for it', (await reports('vote'))[0]?.map === 2 && await seen('.map[data-map="2"] .map-votes .chip'));
  check('my vote is marked with words, not only colour', (await text('.map[data-map="2"]')).includes('Your vote'));
  check('the leader is named', (await text('.map[data-map="2"]')).includes('Leading'));
  await page.evaluate(() => { preview.people[0].vote = 5; preview.send(); });
  check('a level vote is called a tie', (await text('.map[data-map="5"]')).includes('Tied'));
  check('new votes do not move the focus', (await focused()).map === '2');
  await page.evaluate(() => { preview.people[0].vote = null; preview.send(); });
  await page.focus('.map[data-map="random"]');
  await press('Enter');
  await wait(600);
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
    return [...document.querySelectorAll('.seat[data-id]')].every((n) => { const [a, b] = box(n.querySelector('.chip .face')); return Math.abs(b - h) < 1 && a <= w + 1; });
  }));
  const seats = await page.evaluate(() => [...document.querySelectorAll('.seats .seat')].filter((n) => n.checkVisibility({ visibilityProperty: true })).sort((a, b) => a.getBoundingClientRect().y - b.getBoundingClientRect().y).map((n) => n.querySelector('.seat-name, .seat-call > span').textContent));
  check('people come first with the way to invite one more, then bots, then open seats', seats.join() === 'Swift Heron,Juno,Pip,Invite friend,Mika,Captain Gust,Open seat,Open seat' && /3 of 8/.test(await text('.who-count')), seats);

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
  check('a random win says Random map draw and spins the reel', await text('.stage-why') === 'Random map draw' && await comes('.reel'), await text('.stage-why'));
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
  // An open sheet lies over the rest, so only the sheet counts.
  const bad = [], leaves = [], ui = document.querySelector('.soar-ui'), root = ui.querySelector('.sheet.on') ?? ui, shown = (n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const text = walk.currentNode.textContent.trim(), node = walk.currentNode.parentElement;
    if (!text || !shown(node) || node.closest('.veil, svg, .plates, .runners, .scraps, .lock, .tr-place, .flag-emote')) continue;
    const range = document.createRange();
    range.selectNodeContents(walk.currentNode);
    // Lines that scrolled out of the chat or of a list are not on screen.
    const list = node.closest('.chat-log, .board-list, .how-in'), log = list?.getBoundingClientRect(), own = node.closest('.is-me') ? null : list?.querySelector('.is-me')?.getBoundingClientRect();
    const clip = node.getBoundingClientRect(), clips = getComputedStyle(node).overflow !== 'visible';
    for (const r of range.getClientRects()) {
      if (r.width < 1 || (log && (r.bottom > log.bottom + 1 || r.top < log.top - 1))) continue;
      // Your own row lies over the others at the edge of a leaderboard.
      if (own && r.bottom > own.top && r.top < own.bottom) continue;
      // A line's box is taller than its letters, most of all in huge type.
      const box = { left: clips ? Math.max(r.left, clip.left) : r.left, right: clips ? Math.min(r.right, clip.right) : r.right, top: r.top + r.height * 0.22, bottom: r.bottom - r.height * 0.16 };
      leaves.push({ text, node, box, height: box.bottom - box.top });
      if (box.left < left - 2 || box.right > innerWidth - right + 2 || box.top < top - 4 || box.bottom > innerHeight - bottom + 4) bad.push(`"${text}" leaves the safe area`);
    }
  }
  // What is typed into a field counts too, though it is no text of the page.
  for (const field of root.querySelectorAll('input')) {
    if (!field.value || !shown(field)) continue;
    const r = field.getBoundingClientRect(), height = parseFloat(getComputedStyle(field).fontSize) * 0.62, middle = r.top + r.height / 2;
    leaves.push({ text: field.value, node: field, box: { left: r.left, right: r.right, top: middle - height / 2, bottom: middle + height / 2 }, height });
  }
  // On a small screen the open chat is a sheet over the rest. That only counts where it is solid and on top everywhere.
  const chat = ui.querySelector('.chat'), at = chat.getBoundingClientRect(), spots = [0.02, 0.25, 0.5, 0.75, 0.98];
  const sheet = shown(chat) && /^rgb\(/.test(getComputedStyle(chat).backgroundColor) && spots.every((x) => spots.every((y) => chat.contains(document.elementFromPoint(at.x + at.width * x, at.y + at.height * y))));
  leaves.forEach((a, i) => leaves.slice(i + 1).forEach((b) => {
    if (a.node === b.node || (sheet && chat.contains(a.node) !== chat.contains(b.node))) return;
    const x = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left), y = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top);
    if (x > 3 && y > Math.min(a.height, b.height) * 0.4) bad.push(`"${a.text}" covers "${b.text}"`);
  }));
  if (touch) {
    for (const b of root.querySelectorAll('button, .field')) {
      if (!shown(b) || b.closest('[inert]')) continue;
      // Small ones reach further than they look, with an empty ::after around them.
      const r = b.getBoundingClientRect(), more = getComputedStyle(b, '::after'), reach = (a, z) => (more.content === '""' && more.position === 'absolute' ? Math.max(0, -parseFloat(more[a])) + Math.max(0, -parseFloat(more[z])) : 0);
      const w = r.width + reach('left', 'right'), h = r.height + reach('top', 'bottom');
      if (h < 43.5 || w < 43.5) bad.push(`"${b.textContent.trim() || b.ariaLabel || b.querySelector('input')?.ariaLabel}" is only ${Math.round(w)} by ${Math.round(h)}`);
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
    title: 'screen=title', home: 'screen=home&code=KIT', 'home error': 'screen=home&error', 'home long error': 'screen=home&error=That lobby is gone. The connection was lost for too long.',
    lobby: 'screen=lobby&private&host&hold', 'lobby untimed': 'screen=lobby&private&host&solo&players=2', 'lobby as a guest': 'screen=lobby&private&solo&hold', 'lobby open': 'screen=lobby&hold', 'lobby long names': 'screen=lobby&long&private&hold',
    'lobby with friends': 'screen=lobby&private&host&hold&as=in&friends=12&asks=2', 'lobby with two': 'screen=lobby&private&host&solo&players=2&as=in&friends=12', 'lobby inviting': 'screen=lobby&private&host&hold&as=in&friends=12&asks=2&crew=list&who=4&long', 'lobby inviting nobody': 'screen=lobby&private&host&hold&as=in&friends=0&crew=list', 'lobby inviting as a guest': 'screen=lobby&private&host&hold&as=out&crew=list',
    'lobby chat': 'screen=lobby&private&host&hold&chat=8&talk', load: 'screen=load&hold', 'load chat': 'screen=load&hold&chat=8&talk', won: 'screen=draw&at=2&hold', results: 'screen=results&at=2.4&hold', cup: 'screen=cup&hold', pause: 'screen=pause', watch: 'screen=race&at=30&watch&empty', race: 'screen=race&at=30', 'race chat': 'screen=race&at=30&chat=8&talk',
    'ranked gate': 'ranked:screen=gate&code=KITE', 'ranked solo': 'ranked:screen=solo', 'ranked solo unplaced': 'ranked:screen=solo&fresh', 'ranked solo held': 'ranked:screen=solo&held&rest&long', 'ranked solo searching': 'ranked:screen=solo&queue=7&hold',
    'ranked team alone': 'ranked:screen=team&with=0', 'ranked team': 'ranked:screen=team&with=1', 'ranked team searching': 'ranked:screen=team&queue=7&hold&long', 'ranked team guest': 'ranked:screen=team&guest&closed&error',
    'ranked team friends': 'ranked:screen=team&with=0&friends=12&asks=2', 'ranked team closed': 'ranked:screen=team&with=1&guest&closed&friends=12&asks=2', 'ranked team inviting': 'ranked:screen=team&with=1&friends=12&asks=2&crew=list', 'ranked team inviting closed': 'ranked:screen=team&with=1&guest&closed&friends=12&crew=list',
    'ranked found solo': 'ranked:screen=found&at=3&hold&long', 'ranked found team': 'ranked:screen=found&mode=team&at=3&hold&long', 'ranked load': 'ranked:screen=load&mode=team&hold', 'ranked race': 'ranked:screen=race&mode=team',
    'ranked verdict solo': 'ranked:screen=verdict&at=9&hold&long&elo=1205&xp=1100', 'ranked verdict team': 'ranked:screen=verdict&mode=team&at=9&hold&long', 'ranked verdict lost': 'ranked:screen=verdict&mode=team&at=9&hold&lost&held&place=5', 'ranked verdict placing': 'ranked:screen=verdict&at=9&hold&placing=3',
    'ranked ladder': 'ranked:screen=solo&sheet=ladder&rows=40&mine=12', 'ranked ladder long names': 'ranked:screen=team&sheet=ladder&rows=100&mine=400&elo=2410&long', 'ranked ladder unplaced': 'ranked:screen=solo&sheet=ladder&fresh', 'ranked races': 'ranked:screen=solo&sheet=races&long', 'ranked guide': 'ranked:screen=solo&sheet=guide', 'ranked guide unplaced': 'ranked:screen=team&fresh&sheet=guide',
  };
  for (const name of Object.keys(looks)) if (process.env.ONLY && !name.includes(process.env.ONLY)) delete looks[name];
  const picked = wants('tidy') ? Object.keys(SIZES) : Object.keys(SIZES).filter((name) => groups.includes(`tidy:${name}`));
  for (const where of picked) for (const [name, query] of Object.entries(looks)) {
    const [size, touch] = SIZES[where], insets = await open(query, size, touch);
    if (['results', 'cup'].includes(name) || /found|verdict/.test(name)) await wait(1500);
    // The list of friends opens by itself a moment after the page is there, and only counts once it stands.
    if (query.includes('crew=')) await page.waitForFunction(() => { const list = document.querySelector('.crew.on .crew-in'); return list && getComputedStyle(list).transform === 'none'; }, { timeout: 5000 }).catch(() => {});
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
    await open('screen=lobby&private&host&solo&players=2&as=in&friends=12', size, true);
    await tap('.seat-call');
    check(`a tap on the row under the players opens the friends on ${where}`, await comes('.sheet.crew.on') && await text('.here-link') === 'Share invite link', await text('.crew-here'));
    await settle();
    await tap('.mate:first-child [data-act="friend-invite"]');
    check(`and one more invites the first of them on ${where}`, (await reports('invite')).length === 1, await reports('invite'));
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

// From a lobby and from a party to the friends who could come, and what the list says and offers there.
async function invite() {
  const plain = (selector) => page.evaluate((s) => { const n = document.querySelector(s); return n?.checkVisibility({ visibilityProperty: true }) ? n.innerText.replace(/\s+/g, ' ').trim() : null; }, selector);
  const here = async () => ({ title: await plain('.here-title'), seats: await plain('.here-seats'), line: await plain('.here-line'), code: await plain('.crew-code'), link: await plain('.here-link'), add: await plain('.here-add') });
  const deeds = () => page.evaluate(() => [...document.querySelectorAll('.crew-list .mate')].map((n) => [...n.querySelectorAll('.deed')].map((b) => b.innerText.trim()).join(' ')));
  const until = async (fn, ms = 3000) => { let got; for (const end = Date.now() + ms; !(got = await fn()) && Date.now() < end;) await wait(40); return got; };
  const shut = async () => { await press('Escape'); await until(async () => !(await seen('.sheet.crew.on'))); };

  await open('screen=lobby&private&host&solo&players=2&as=in&friends=12&asks=2');
  check('the button on top says how many friends are online', await comes('.lobby .call-friends .crew-online') && await plain('.lobby .call-friends') === 'Invite friends 8 online', await plain('.lobby .call-friends'));
  for (const [way, selector] of [['the button on top', '.lobby .call-friends'], ['the one under the players', '.seat-call'], ['any open seat', '.seat.is-free:nth-last-child(2 of .seat.is-free:not([hidden]))']]) {
    await page.click(selector);
    const now = await comes('.sheet.crew.on') && await here();
    check(`${way} leads to the friends, and says into what they are invited`, /^Invite to custom lobby$/i.test(now.title) && now.seats === '2/8 seats' && now.code === 'KITE' && now.link === 'Copy invite link' && now.add === null && (await focused()).act === 'friend-invite' && (await focused()).marked, { ...now, ...await focused() });
    await shut();
    check(`${way} has the focus again after that`, await screen() === 'lobby' && (await focused()).shown && (await focused()).marked, await focused());
  }
  await page.focus('.seat-call');
  await press('Enter');
  check('Enter on the row under the players opens it too', await comes('.sheet.crew.on'));
  const offers = await deeds();
  check('everybody online can be invited, whoever can be joined has that beside it, and whoever is offline has nothing', offers.filter((t) => /Invite$/.test(t)).length === 8 && offers.filter((t) => t === 'Join Invite').length === 2 && offers.slice(8).join('') === '', offers);
  const ways = [];
  for (let i = 0; i < 4; i++) { await press('ArrowUp'); ways.push((await focused()).act); }
  check('up from the friends the arrows pass the field and the link on their way to the tabs', ways.join() === 'filter,race-invite,friend-tab,friend-tab' || ways.slice(0, 3).join() === 'filter,race-invite,friend-tab', ways);
  await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text) => { window.copied = text; } } }); });
  await page.click('.here-link');
  check('one press copies the link, and says so', await until(async () => await plain('.here-link') === 'Link copied') && await page.evaluate(() => window.copied) === 'https://soar.example/#KITE', [await plain('.here-link'), await page.evaluate(() => window.copied ?? null)]);
  await page.click('.mate:first-child [data-act="friend-invite"]');
  const asked = await reports('invite');
  check('Invite asks that friend, and nobody else', asked.length === 1 && asked[0].to === await page.evaluate(() => document.querySelector('.mate [data-act="friend-open"]').dataset.id), asked);
  check('and the button turns into how it stands', await until(async () => /Invited$/.test((await deeds())[0])) && await page.evaluate(() => document.querySelector('.mate [data-act="friend-invite"]').getAttribute('aria-disabled')) === 'true', (await deeds())[0]);
  check('until they answer', await until(async () => /Joining\u2026$|Declined$/.test((await deeds())[0]), 5000), (await deeds())[0]);
  await page.evaluate(() => { preview.people.push(...structuredClone(Array(6).fill(preview.people[0])).map((p, i) => ({ ...p, id: 10 + i, name: `Pilot ${i}` }))); preview.send(); });
  check('a full lobby has no way in, and says so', await until(async () => /^Lobby full$/i.test((await here()).title)) && (await here()).link === null && (await deeds()).every((t) => !/Invite$/.test(t)), [await here(), await deeds()]);
  await shut();
  check('and no seat to call somebody to', await page.evaluate(() => ![...document.querySelectorAll('.seat:is(.is-invite, .is-free)')].some((n) => n.checkVisibility())));

  await open('screen=lobby&private&host&solo&players=1&as=in&friends=0');
  await page.click('.lobby .call-friends');
  await comes('.sheet.crew.on');
  let now = await here();
  check('without friends the link comes first, and the way to add some stands beside it', now.link === 'Copy invite link' && now.add === 'Add a friend' && /No friends on your list yet/.test(now.line) && (await focused()).act === 'race-invite', { ...now, ...await focused() });
  check('they share a row, as large as the only thing to do here should be', await page.evaluate(() => { const [add, link] = ['.here-add', '.here-link'].map((s) => document.querySelector(s).getBoundingClientRect()); return add.height > 48 && Math.abs(add.top - link.top) < 1 && Math.abs(add.width - link.width) < 1 && add.right <= link.left + 1; }));
  check('and the empty list says what it will be good for', /^Friends you add show up here/.test(await plain('.crew-list')), await plain('.crew-list'));
  await page.click('.here-add');
  check('adding leads to the field that finds them', (await focused()).act === 'mate' && await seen('.my-tag'), await focused());
  await open('screen=lobby&private&host&solo&players=1&as=out');
  await page.click('.seat-call');
  await comes('.sheet.crew.on');
  now = await here();
  check('a guest can hand out the link as well, and sign in', now.link === 'Copy invite link' && now.add === null && await seen('.crew .google'), now);

  await open('ranked:screen=team&with=0&friends=12');
  check('a free place in the party says what it is for', await comes('.flag-slot .crew-online') && await plain('.flag-slot') === 'Invite friend 8 online' && await plain('.wing-party .call-friends') === 'Invite friends 8' && await plain('.party-size') === '1/3', [await plain('.flag-slot'), await plain('.wing-party .call-friends'), await plain('.party-size')]);
  for (const [way, selector] of [['a free place', '.flag-slot'], ['the button of the party', '.wing-party .call-friends']]) {
    await page.click(selector);
    now = await comes('.sheet.crew.on') && await here();
    check(`${way} leads to the friends, and says into what they are invited`, /^Invite to Ranked 3v3 party$/i.test(now.title) && now.seats === '1/3 in party' && now.code === 'KITE' && now.link === 'Copy invite link', now);
    await shut();
  }
  await open('ranked:screen=team&with=1&guest&closed&friends=12&asks=0');
  check('a closed party says that only its leader can invite', /Party closed.*Only the leader can invite/s.test(await text('.flag-slot')) && await page.evaluate(() => document.querySelector('.flag-slot').disabled && document.querySelector('.wing-party .call-friends').disabled) && await plain('.wing-party .call-friends') === 'Party closed' && !(await seen('.wing-party [data-act="ranked-invite"]')), await text('.wing-party'));
  await page.click('.ranked-top .to-friends');
  await comes('.sheet.crew.on');
  now = await here();
  check('and so does the list, where nobody has a button to invite them', /^Party closed$/i.test(now.title) && now.link === null && (await deeds()).every((t) => !/Invite/.test(t)) && (await deeds()).includes('Join'), [now, await deeds()]);
  await open('ranked:screen=team&with=2&friends=12');
  check('a full party has neither a free place nor a link', !(await seen('.flag-slot')) && await plain('.wing-party .call-friends') === 'Party full' && !(await seen('.wing-party [data-act="ranked-invite"]')), await text('.wing-party'));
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

async function ranked() {
  const go = () => page.evaluate(() => { const n = document.querySelector('.ranked-go'); return { says: n.lastElementChild.textContent, off: n.getAttribute('aria-disabled') === 'true', under: document.querySelector('.ranked-says').textContent }; });
  await open('ranked:screen=gate');
  check('the gate offers to sign in and has the focus there', await comes('.gate .google') && (await focused()).act === 'sign-in' && (await focused()).marked, await focused());
  check('it hangs up the banner of the guest', /Swift Heron/.test(await text('.gate-flag')) && await seen('.gate-flag .flag-art') && !(await seen('.stand .flag')));
  await press('Enter');
  check('Enter signs in for Ranked', (await reports('ranked-sign-in')).length === 1);
  await page.evaluate(() => preview.send());
  await wait(100);
  check('after signing in the lobby takes its place, with the focus on Find match', !(await seen('.gate')) && await seen('.stand .flag') && (await focused()).act === 'ranked-go' && (await focused()).marked, await focused());
  for (const [as, words] of [['none', /no accounts/], ['google', /did not work/], ['lost', /No connection/], ['asking', /One moment/]]) {
    await open(`ranked:screen=gate&as=${as}`);
    check(`the gate has words for ${as}`, words.test(await text('.gate-line')) && await seen('.gate .google') === (as === 'google'), await text('.gate-line'));
  }
  await press('Escape');
  check('Esc goes back to the title', (await reports('close')).length === 1 && await screen() === 'menu');

  await open('ranked:screen=solo');
  check('a solo pilot hangs alone, with nobody to invite or to talk to', await page.evaluate(() => document.querySelectorAll('.stand .flag').length === 1 && !document.querySelector('.flag-slot')) && !(await seen('.wing-party')) && !(await seen('.chat')));
  check('the wings say rank, rating and the last races', /Silver II/.test(await text('.wing-me')) && /1168/.test(await text('.wing-me')) && /57 to Silver III/.test(await text('.wing-next')) && (await page.evaluate(() => document.querySelectorAll('.races li').length)) === 5);
  let walk = await unreached('.ranked');
  check('arrows reach every button of a solo pilot', walk.count > 6 && !walk.missed.length && !walk.lost.length, walk);
  await page.evaluate(() => document.querySelector('.ranked-go').focus());
  await press('KeyR');
  await wait(400);
  check('R begins the search', (await reports('ready'))[0]?.on === true && (await go()).says === 'In queue' && await seen('.seek') && /0:0\d/.test(await text('.seek-time')) && /1 of 6 pilots, within 150 points/.test(await text('.seek-more')), await go());
  await press('Escape');
  check('Esc calls it off and stays in the lobby', (await reports('ready'))[1]?.on === false && await screen() === 'ranked' && (await go()).says === 'Find match');
  await wait(600);
  check('and the clock is gone', !(await seen('.seek')));
  await press('Escape');
  check('Esc again goes back to the title at once', (await reports('close')).length === 1 && await screen() === 'menu');
  await open('ranked:screen=solo&rest');
  await press('KeyR');
  check('after leaving a race the search has to wait, and it says for how long', (await reports('ready')).length === 0 && (await go()).off && /search again in 0:4\d/.test((await go()).under), await go());
  await open('ranked:screen=solo&held');
  check('a shield says that it holds', /holds until you lose points again/.test(await text('.wing-next')));

  const tab = () => text('.ladder [aria-selected="true"]');
  await open('ranked:screen=solo&rows=30&mine=12');
  await press('KeyL');
  await wait(500);
  check('L opens the leaderboard of the mode, with the pilot marked', await seen('.sheet.ladder.on') && await tab() === 'Solo' && await text('.ladder-head small') === '30 pilots' && /Swift Heron/.test(await text('.ladder .is-me')) && /1168/.test(await text('.ladder .is-me')), await text('.ladder-head'));
  await press('ArrowRight');
  await wait(400);
  check('an arrow turns to the other mode', await tab() === 'Team 3v3' && await page.evaluate(() => preview.account.calls.filter(([what]) => what === 'ladder').map(([, mode]) => mode).join()) === 'solo,team');
  await press('ArrowRight');
  await wait(400);
  check('and to your own races', await tab() === 'Your races' && await page.evaluate(() => document.querySelectorAll('.flights > li').length) === 8 && /Won|Lost/.test(await text('.flights')));
  await page.evaluate(() => document.querySelector('.flights .flight').focus());
  await press('Enter');
  check('a race opens to show all six, and only as text', await page.evaluate(() => document.querySelectorAll('.field-of li').length) === 6 && /Someone who left Soar/.test(await text('.field-of')));
  await press('Escape');
  await wait(300);
  check('Esc closes the sheet and stays in the lobby, with the focus back where it was', !(await seen('.sheet.ladder.on')) && await screen() === 'ranked' && (await focused()).act === 'ranked-ladder' && (await reports('close')).length === 0, await focused());
  await page.click('[data-act="ranked-races"]');
  await wait(200);
  check('the wing leads straight to your races', await tab() === 'Your races');
  await press('Escape');
  await wait(300);
  await page.click('[data-act="ranked-guide"]');
  await wait(200);
  check('how it works shows every tier and where the pilot stands', await page.evaluate(() => document.querySelectorAll('.rung').length) === 9 && /Silver II/.test(await text('.rung.is-me')) && /57 points to Silver III/.test(await text('.rung.is-me')), await text('.rung.is-me'));
  await press('KeyR');
  await press('Escape');
  check('a key in a sheet does nothing in the lobby behind it', (await reports('ready')).length === 0 && !(await seen('.sheet.how.on')));

  await open('ranked:screen=team&with=0&closed');
  check('a team lobby has two free places beside the leader', await page.evaluate(() => [...document.querySelector('.stand').children].map((n) => n.classList.contains('flag')).join()) === 'false,true,false');
  await page.click('.flag-slot');
  await wait(400);
  check('a plus shows which friends could come, and leaves the door shut', await seen('.sheet.crew.on') && /Invite/.test(await text('.crew-list')) && (await reports('door')).length === 0, await text('.crew-list'));
  await page.click('.crew-here [data-act="ranked-invite"]');
  await wait(80);
  check('the link to a closed party opens it before it is handed out', (await reports('door'))[0]?.on === true && await text('.crew-code') === 'KITE', await text('.crew-here'));
  await press('Escape');
  await wait(400);
  await page.click('.door-switch');
  check('the door shuts again', (await reports('door'))[1]?.on === false && /Closed party/.test(await text('.door-switch')));
  await page.click('[name="party"]');
  await page.keyboard.type('zzzz');
  await wait(80);
  check('four letters join a friend, and a wrong code says so', (await reports('party-join'))[0]?.code === 'ZZZZ' && /ZZZZ/.test((await go()).under), await go());
  await page.evaluate(() => { const input = document.querySelector('[name="party"]'), data = new DataTransfer(); data.setData('text', 'https://soar.example/?party=KITE'); input.focus(); input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })); });
  check('a pasted invite link joins its party', (await reports('party-join')).at(-1).code === 'KITE');
  await page.click('.modes [data-mode="solo"]');
  check('the mode is a press away', (await reports('mode'))[0]?.mode === 'solo' && !(await seen('.flag-slot')));

  await open('ranked:screen=team');
  check('the leader hangs in the middle with a crown, the others beside them', await page.evaluate(() => [...document.querySelectorAll('.stand .flag')].map((n) => `${n.querySelector('.flag-name').textContent.trim()}${n.classList.contains('is-lead') ? '*' : ''}`).join()) === 'Mika,Swift Heron*,Juno');
  check('ready and not ready are words', /Ready/.test(await text('.stand > :nth-child(1) .flag-state')) && /Not ready/.test(await text('.stand > :nth-child(3) .flag-state')));
  check('it waits for whoever is not ready', (await go()).under === 'Waiting for Juno', await go());
  check('company has a chat, and solo is out of reach', await seen('.chat') && await page.evaluate(() => document.querySelector('.modes [data-mode="solo"]').disabled));
  walk = await unreached('.ranked');
  check('arrows reach every button of a leader', walk.count > 9 && !walk.missed.length && !walk.lost.length, walk);
  await page.hover('.flag-kick[data-id="3"]');
  await wait(60);
  check('pointing at the button that does it opens no course behind the lobby', (await focused()).act === 'ranked-kick' && (await reports('preview')).length === 0, { ...await focused(), opened: await reports('preview') });
  await page.evaluate(() => document.querySelector('.flag-kick[data-id="3"]').click());
  await wait(80);
  check('the leader can take somebody out', (await reports('kick'))[0]?.id === 3 && await page.evaluate(() => document.querySelectorAll('.stand .flag').length) === 2 && /Juno left/.test(await text('.chat-log')));
  await press('Digit2');
  check('an emote pops up on a banner', (await reports('emote'))[0]?.index === 1 && await page.evaluate(() => document.querySelector('.is-me .flag-emote').textContent.length > 0));
  await press('KeyT');
  await page.keyboard.type('r1 go');
  await press('Enter', 'Escape');
  check('what is typed in the chat is only text', (await reports('chat'))[0]?.text === 'r1 go' && (await reports('ready')).length === 0 && (await reports('emote')).length === 1);
  await press('Escape');
  check('leaving a party asks first', (await reports('close')).length === 0 && /again/.test(await text('.ranked-back')), await text('.ranked-back'));
  await press('Escape');
  check('and then leaves', (await reports('close')).length === 1 && await screen() === 'menu');
  await open('ranked:screen=team&guest');
  check('a guest cannot change the mode, the door or the crew', await page.evaluate(() => document.querySelector('.door-switch').disabled && !document.querySelector('.flag-kick') && document.querySelector('.modes [data-mode="solo"]').disabled) && (await go()).says === 'Ready up', await go());
  await page.evaluate(() => { preview.members[0].name = '<img src=x onerror=window.hacked=1>'; preview.send(); });
  await wait(200);
  check('a name on a banner is only text', await page.evaluate(() => !window.hacked && !document.querySelector('.stand img') && document.querySelector('.stand').textContent.includes('<img')));

  await open('ranked:screen=found&mode=team&at=2');
  check('match found shows both sides, the map and which side is mine', await page.evaluate(() => [...document.querySelectorAll('.faceoff-side')].map((n) => n.querySelectorAll('.flag').length).join()) === '3,3' && /Solar.*Your side/s.test(await text('.faceoff-side.is-solar')) && /Neon Meridian/.test(await text('.faceoff-map')));
  check('AI is marked', (await page.evaluate(() => [...document.querySelectorAll('.faceoff .flag-level b')].filter((n) => n.textContent === 'AI').length)) === 3);
  await open('ranked:screen=found&at=2');
  check('alone there is one row of six', await page.evaluate(() => document.querySelectorAll('.faceoff .flag').length === 6 && !document.querySelector('.faceoff-side')));

  await open('ranked:screen=race&mode=team');
  await wait(100);
  check('a team race shows both scores beside the clock', (await text('.score .is-solar b')) === '20' && (await text('.score .is-lunar b')) === '11' && await page.evaluate(() => document.querySelector('.score .is-solar').matches('.is-lead.is-mine')), await text('.score'));
  check('a teammate has the mark of the side on the plate', await page.evaluate(() => [...document.querySelectorAll('.plate')].filter((n) => n.classList.contains('is-mate')).length === 2 && document.querySelectorAll('.plate .team-mark').length === 2));
  await open('ranked:screen=race');
  check('alone there is no score', !(await seen('.score')));

  await open('ranked:screen=verdict&elo=1205&delta=24&at=0');
  await wait(300);
  check('the verdict begins with the rating from before', await text('.rise-elo b') === '1205' && await text('.rise-rank') === 'Silver II', await text('.rise-elo'));
  await wait(6200);
  check('it climbs, crosses the line and says so', await text('.rise-elo b') === '1229' && await text('.rise-rank') === 'Silver III' && await text('.rise-word') === 'Rank up' && /71 to Gold I/.test(await text('.rise-next')), await text('.verdict-rank'));
  check('with a sound for it', (await reports('cue')).some((c) => c.name === 'up'));
  await press('KeyR');
  check('R queues again', (await reports('again')).length === 1);
  await press('Escape');
  check('Esc goes back to the lobby', (await reports('leave')).length === 1);
  await open('ranked:screen=verdict&mode=team&at=9&lost');
  check('a lost team race says so, and shows the score', await text('.verdict-big') === 'Defeat' && /20.*10/s.test(await text('.verdict-score')) && /\u221218/.test(await text('.rise-elo')), await text('.verdict-score'));
  await open('ranked:screen=verdict&at=9&placing=1');
  check('a placement race hides the number and counts down', !(await text('.rise-elo b')) && /2 more races until you have a rank/.test(await text('.rise-next')), await text('.verdict-rank'));
  await open('ranked:screen=verdict&at=0&placing=3');
  await wait(6400);
  check('the third one places you', await text('.rise-word') === 'You are placed' && /Silver I/.test(await text('.rise-rank')), await text('.verdict-rank'));
  await open('ranked:screen=verdict&at=9&unsaved');
  check('a rating that could not be saved is said out loud', /could not be saved/.test(await text('.rise-next')));

  await open('ranked:screen=team&with=1', PHONES.portrait, true);
  await tap('.ranked-go');
  check('a tap gets ready', (await reports('ready'))[0]?.on === true);
  await tap('.flag-kick');
  check('a tap takes somebody out', (await reports('kick'))[0]?.id === 1);
}

try {
  for (const group of [keys, chat, invite, tidy, touch, hud, ranked]) if (wants(group.name) || (group === tidy && groups.some((name) => name.startsWith('tidy:')))) await group();
} catch (e) { check('ran to the end', false, e.message); } finally { if (borrowed) { await page.close(); await browser.disconnect(); } else await browser.close(); }
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
