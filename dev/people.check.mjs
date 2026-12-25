// People with accounts in the game itself, on the real server: what they say to each other, how they become friends and bring
// each other along, and what they buy.
// NO_HMR=1 npx vite --port 3140 --strictPort, then: node dev/people.check.mjs [group...] [--out folder]
//   lobby, party, match   the chat of a custom lobby, of a party and of a match, on every size of screen
//   verdict   a whole ranked race, what it paid, and the chat after it. Takes three minutes
//   friends   adding by name and by code, saying yes, joining, and taking somebody off the list
//   invite    from the title, from a lobby, into a closed party, and a no     flight   one that comes while somebody flies
//   seats     strangers in a lobby, and a guest who signs in there     drawer   the list and the cards on every size of screen
//   shop      buying and wearing
// No group means all of them, a few at a time, each with people of its own. They sign in as somebody new every time.
// Needs the graphics card.
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2), at = args.indexOf('--out'), out = at < 0 ? null : args.splice(at, 2)[1];
const base = process.env.URL || 'http://localhost:3140', stamp = Date.now().toString(36).slice(-4);
const chrome = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), PATIENCE = 12000, A_RACE = 200000;
if (out) mkdirSync(out, { recursive: true });

const SIZES = {
  '720p': [1280, 720], '1080p': [1920, 1080], wide: [2560, 1080], narrow: [960, 720], squat: [1000, 560],
  landscape: [844, 390, { left: 47, right: 47, bottom: 21, top: 0 }], portrait: [390, 844, { left: 0, right: 0, bottom: 34, top: 47 }], small: [360, 616, {}], tablet: [1180, 820, {}], tabletTall: [820, 1180, {}],
};

let passes = 0, failures = 0;
const check = (name, ok, detail) => { if (ok) passes++; else { failures++; console.log(`FAIL ${name}${detail === undefined ? '' : ` ${JSON.stringify(detail)}`}`); } return Boolean(ok); };
// For what everything after it needs. Its group ends there.
const need = (name, ok, detail) => { if (!check(name, ok, detail)) throw new Error(name); };

const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--mute-audio', '--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] });

// Loading is the heavy part: the world is built then. Two pages do it at a time, and the others wait their turn.
const gate = { free: 2, line: [] };
async function alone(load) {
  if (gate.free) gate.free--; else await new Promise((go) => gate.line.push(go));
  try { return await load(); } finally { const next = gate.line.shift(); if (next) next(); else gate.free++; }
}

// Somebody at a computer of their own.
class Person {
  static async make(name) {
    const me = new Person(), context = await browser.createBrowserContext();
    me.name = name;
    me.page = await context.newPage();
    me.cdp = await me.page.createCDPSession();
    me.page.on('pageerror', (e) => check(`${name} has no page errors`, false, String(e.stack ?? e.message).split('\n').slice(0, 6)));
    me.page.on('console', (m) => { if (m.type() === 'error' && !/favicon|status of 401/.test(m.text())) check(`${name} has a clean console`, false, m.text()); });
    await me.page.evaluateOnNewDocument(() => { if (!localStorage.getItem('soar.v5')) localStorage.setItem('soar.v5', JSON.stringify({ settings: { quality: 'low', master: 0 } })); });
    await me.size('720p');
    return me;
  }

  async size(name) {
    const [width, height, insets] = SIZES[name], touch = Boolean(insets);
    if (this.at === name) return;
    this.at = name;
    this.touch = touch;
    await this.page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch });
    await this.cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: insets ?? {} });
    // A busy computer takes a while to lay the page out anew, and what the game does about it comes a frame later.
    await this.page.waitForFunction((w, h) => innerWidth === w && innerHeight === h, { timeout: this.patience, polling: 30 }, width, height).catch(() => {});
    // Chrome loads the page again when a mouse becomes a finger.
    if (this.page.url().startsWith('http')) await this.loaded();
    await this.see(() => new Promise((go) => { requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(go))); }));
    await wait(150);
  }

  go(path) {
    return alone(async () => {
      await this.page.goto(`${base}${path}`, { waitUntil: 'load', timeout: 60000 });
      await this.loaded();
    });
  }
  loaded() { return this.page.waitForFunction(() => window.game?.state.run && !window.last && !document.getElementById('boot'), { timeout: 60000 }); }
  // Presses something that leads to another page, and waits until that is the game again.
  async follow(selector) {
    await this.see(() => { window.last = true; });
    await this.hit(selector);
    await this.loaded().catch(async () => need(`${this.name}: ${selector} leads back into the game`, false, await this.screen()));
  }

  // Signs in as somebody new, under this name.
  async signIn(group) {
    await this.go(`/api/auth/google?to=profile&as=${group}-${this.name.toLowerCase().replace(/\W/g, '')}-${stamp}`);
    await this.until('the account is there', () => game.account.state === 'in');
    await this.see((name) => game.profile.change({ name }), this.name);
    // It is sent a moment later, and others find them by it.
    const known = () => this.see(async (name) => (await game.account.request('GET', '/me')).said?.player?.name === name, this.name);
    for (let i = 0; i < 12 && !(await known()); i++) await wait(1000);
  }

  see(fn, ...rest) { return this.page.evaluate(fn, ...rest); }
  patience = PATIENCE;
  async until(what, fn, ...rest) {
    try { await this.page.waitForFunction(fn, { timeout: this.patience, polling: 60 }, ...rest); } catch { await this.shot(`failed-${this.name}`); need(`${this.name}: ${what}`, false, await this.screen()); }
  }
  screen() { return this.see(() => { const { dataset } = document.querySelector('.soar-ui') ?? { dataset: {} }; return { screen: dataset.screen, view: document.querySelector('.menu')?.dataset.view, room: dataset.room }; }); }
  async press(...keys) { for (const key of keys) await this.page.keyboard.press(key); await wait(60); }
  async type(text) { await this.page.keyboard.type(text); }
  // Presses a spot inside something, the middle of it unless told otherwise, the way a hand does: once it has stopped moving.
  async hit(selector, x = 0.5, y = 0.5) {
    const spot = await this.see(async (s, fx, fy) => {
      const find = () => [...document.querySelectorAll(s)].find((n) => n.checkVisibility({ visibilityProperty: true }))?.getBoundingClientRect(), frame = () => new Promise((r) => requestAnimationFrame(r));
      let was = null, still = 0;
      for (let i = 0; i < 240 && still < 3; i++) { const r = find(); still = r && was && Math.hypot(r.x - was.x, r.y - was.y) < 0.2 ? still + 1 : 0; was = r; await frame(); }
      return was && { x: was.x + was.width * fx, y: was.y + was.height * fy };
    }, selector, x, y);
    if (!spot) await this.shot(`failed-${this.name}`);
    need(`${this.name}: ${selector} is there to press`, spot, await this.screen());
    if (this.touch) await this.page.touchscreen.tap(spot.x, spot.y); else await this.page.mouse.click(spot.x, spot.y);
    await wait(90);
  }
  text(selector) { return this.see((s) => { const n = document.querySelector(s); return n?.checkVisibility({ visibilityProperty: true }) ? n.innerText.replace(/\s+/g, ' ').trim() : null; }, selector); }
  shown(selector) { return this.see((s) => [...document.querySelectorAll(s)].some((n) => n.checkVisibility({ visibilityProperty: true, opacityProperty: true })), selector); }
  // Whether a hand gets to all of these, and nothing lies on them.
  covered(selector) {
    return this.see((s) => [...document.querySelectorAll(s)].filter((n) => n.checkVisibility({ visibilityProperty: true })).flatMap((n) => {
      const r = n.getBoundingClientRect(), bad = [], name = n.dataset.act ?? n.name ?? n.className;
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push(`${name} leaves the screen`);
      for (const [x, y] of [[0.5, 0.5], [0.06, 0.5], [0.94, 0.5]]) { const top = document.elementFromPoint(r.x + r.width * x, r.y + r.height * y); if (!top || !(n.contains(top) || top.contains(n))) bad.push(`${name} lies under ${top?.className || top?.tagName}`); }
      return bad;
    }), selector);
  }
  lines() { return this.see(() => [...document.querySelectorAll('.chat-log li[data-from]')].filter((n) => !n.hidden).map((n) => n.dataset.line)); }
  hears(line) { return this.until(`reads "${line}"`, (l) => [...document.querySelectorAll('.chat-log li[data-from]')].some((n) => n.dataset.line === l), line); }
  typing() { return this.see(() => document.activeElement === document.querySelector('.chat input')); }
  typed() { return this.see(() => document.querySelector('.chat input').value); }
  async shot(name) { if (out) await this.page.screenshot({ path: join(out, `${name}.png`) }); }
}

const crews = new Map();
const signedIn = async (group, ...names) => {
  const all = await Promise.all(names.map((name) => Person.make(name)));
  crews.set(group, all);
  await Promise.all(all.map((p) => p.signIn(group)));
  return all;
};

// The chat of the place both are in, with a mouse and with a finger, on every size of screen.
async function talk(where, ann, ben, sizes) {
  for (const size of sizes) {
    await ann.size(size);
    await wait(250);
    const place = `${where} ${size}`, sheet = !(await ann.shown('.chat input'));
    await ann.shot(`${where}-${size}`);
    if (sheet) {
      check(`${place}: a button stands for the chat`, await ann.shown('.chat-open'), await ann.screen());
      check(`${place}: nothing lies on it`, !(await ann.covered('.chat-open')).length, await ann.covered('.chat-open'));
      await ann.hit('.chat-open');
      await wait(300);
      await ann.shot(`${where}-${size}-open`);
    }
    const under = await ann.covered(sheet ? '.chat :is(.chat-say, input, [data-act="chat-send"], .chat-close)' : '.chat :is(.chat-say, input, [data-act="chat-send"])');
    check(`${place}: a hand gets to the field and to Send`, !under.length, under);
    if (sheet) check(`${place}: the open chat can be closed`, await ann.shown('.chat-close'));
    // The very edge of the bar, beside the text.
    await ann.hit('.chat-say', 0.012, 0.5);
    check(`${place}: a press anywhere on the bar starts typing`, await ann.typing());
    const line = `${size} RWASD 1-6`;
    await ann.type(line);
    check(`${place}: letters and numbers stay in the line`, await ann.typed() === line, await ann.typed());
    await ann.hit('.chat [data-act="chat-send"]');
    check(`${place}: Send sends it and the field stays`, await ann.typed() === '' && await ann.typing(), { typed: await ann.typed(), typing: await ann.typing() });
    await ann.hears(`Ann: ${line}`);
    await ben.hears(`Ann: ${line}`);
    await ben.hit('.chat input');
    await ben.type(`r and 1, ${size}`);
    await ben.press('Enter');
    await ann.hears(`Ben: r and 1, ${size}`);
    if (sheet) { await ann.hit('.chat-close'); check(`${place}: Close gives the screen back`, !(await ann.shown('.chat input'))); } else await ann.press('Escape');
    check(`${place}: afterwards the keys are keys again`, !(await ann.typing()));
  }
}
const CHATS = ['720p', '1080p', 'wide', 'narrow', 'squat', 'portrait', 'landscape', 'small', 'tablet', 'tabletTall'];

// The party of Ranked, with both of them in it.
async function together(ann, ben) {
  await ann.go('/?open=ranked');
  await ann.until('is in Ranked', () => game.race.party);
  check('alone in Ranked there is nobody to talk to, and no chat', !(await ann.shown('.chat')));
  await ben.go(`/?party=${await ann.see(() => game.race.party.code)}`);
  for (const p of [ann, ben]) await p.until('is in the party', () => game.race.party?.members.length === 2 && document.querySelector('.soar-ui').dataset.room === 'party');
}

async function lobby() {
  const [ann, ben] = await signedIn('lobby', 'Ann', 'Ben');
  await ann.press('Escape');
  await ann.press('Digit3');
  await ann.hit('.door-create');
  await ann.until('is in a lobby', () => document.querySelector('.soar-ui').dataset.screen === 'lobby');
  await ann.press('KeyT');
  check('T opens the chat of a lobby with nobody else in it', await ann.typing() && await ann.typed() === '');
  await ann.type('is this on');
  await ann.press('Enter');
  await ann.hears('Ann: is this on');
  const room = await ann.see(() => game.race.room.code);
  await ben.go(`/?room=${room}`);
  await ben.until('is in the lobby', () => document.querySelector('.soar-ui').dataset.screen === 'lobby');
  await ben.hears('Ann: is this on');
  await ann.press('Escape');
  await talk('lobby', ann, ben, CHATS);
}

async function party() {
  const [ann, ben] = await signedIn('party', 'Ann', 'Ben');
  await together(ann, ben);
  await ann.press('KeyT');
  check('T opens the chat of the party', await ann.typing() && await ann.typed() === '');
  await ann.press('Escape');
  await talk('party', ann, ben, CHATS);
}

// Into a match and out again.
async function match() {
  const [ann, ben] = await signedIn('match', 'Ann', 'Ben');
  await together(ann, ben);
  for (const [writer, reader, text] of [[ann, ben, 'one'], [ben, ann, 'two'], [ann, ben, 'three']]) {
    await writer.press('KeyT');
    await writer.type(text);
    await writer.press('Enter', 'Escape');
    await reader.hears(`${writer.name}: ${text}`);
  }
  const before = await ben.lines();
  await Promise.all([ann, ben].map((p) => p.hit('.ranked-go')));
  for (const p of [ann, ben]) await p.until('has a match', () => game.race.room?.ranked);
  check('the match starts with an empty chat', !(await ben.lines()).length, await ben.lines());
  await ben.until('the map loads', () => document.querySelector('.soar-ui').dataset.screen === 'stage');
  await ben.press('KeyT');
  await ben.type('good luck');
  await ben.press('Enter');
  await ann.hears('Ben: good luck');
  await ben.press('Escape', 'Escape', 'Escape');
  await ben.until('is back in the party', () => !game.race.room && document.querySelector('.soar-ui').dataset.screen === 'ranked');
  await ben.hears(before.at(-1));
  check('what the party said is there again, and nothing from the match', JSON.stringify(await ben.lines()) === JSON.stringify(before), { before: before.length, now: (await ben.lines()).length });
}

// One they stay in until the end. Neither of them leaves the start, so the AI racers decide it.
async function verdict() {
  const [ann, ben] = await signedIn('verdict', 'Ann', 'Ben'), both = [ann, ben], coins = (p) => p.see(() => game.account.wallet.coins);
  await together(ann, ben);
  await ann.press('KeyT');
  await ann.type('ready?');
  await ann.press('Enter', 'Escape');
  await ben.hears('Ann: ready?');
  // One flies on a phone and the other at a desk. The page is loaded again for that, which would take too long at the verdict.
  await ann.size('portrait');
  await ann.until('is back in the party', () => game.race.party?.members.length === 2 && document.querySelector('.soar-ui').dataset.screen === 'ranked');
  const before = await Promise.all(both.map(coins));
  await Promise.all(both.map((p) => p.hit('.ranked-go')));
  for (const p of both) p.patience = A_RACE;
  for (const p of both) await p.until('flies', () => game.race.room?.ranked && document.querySelector('.soar-ui').dataset.screen === 'game');
  await Promise.all(both.map((p) => p.until('sees the verdict', () => document.querySelector('.soar-ui').dataset.screen === 'verdict')));
  for (const p of both) p.patience = PATIENCE;
  for (const [i, p] of both.entries()) {
    await p.until('hears what it paid', () => /\d/.test(document.querySelector('.verdict .pay')?.textContent));
    const paid = await p.see(() => Number(document.querySelector('.verdict .pay b').textContent.replace(/\D/g, '')));
    check(`${p.name} has what the verdict says`, paid > 0 && await coins(p) === before[i] + paid, { paid, before: before[i], now: await coins(p) });
  }
  await talk('verdict', ann, ben, ['portrait', 'landscape', 'small']);
  await Promise.all(both.map((p) => p.hit('[data-act="verdict-lobby"]')));
  for (const p of both) await p.until('is back in the party', () => !game.race.room && game.race.party?.members.length === 2 && document.querySelector('.soar-ui').dataset.screen === 'ranked');
  for (const p of both) check(`${p.name} reads what the party said, and nothing from the match`, (await p.lines()).join() === 'Ann: ready?', await p.lines());
  await ben.press('KeyT');
  await ben.type('gg');
  await ben.press('Enter', 'Escape');
  await ann.hears('Ben: gg');
}

// ---- friends ----

// Both are on the title screen, and their line to the server is up.
async function atHome(...people) {
  for (const p of people) {
    await p.until('hears of friends', () => game.friends.live && game.friends.ready);
    await p.press('Escape');
    await p.until('is on the title screen', () => document.querySelector('.menu').dataset.view === 'title');
  }
}
// They asked each other some time ago.
async function befriended(ann, ben) {
  const id = (p) => p.see(() => game.account.id);
  await ann.see((playerId) => game.friends.request({ playerId }), await id(ben));
  await ben.see((playerId) => game.friends.request({ playerId }), await id(ann));
  for (const p of [ann, ben]) await p.until('has a friend', () => game.friends.friends.length === 1 && game.friends.online === 1);
  // The news about it would stand in front of what comes next.
  for (const p of [ann, ben]) await p.until('has read about it', () => !document.querySelector('.knock'));
}
const rowOf = (p) => p.text('.crew .mate');
const inLobby = () => document.querySelector('.soar-ui').dataset.screen === 'lobby';

async function friends() {
  const [ann, ben] = await signedIn('friends', `Ann ${stamp}`, `Ben ${stamp}`);
  await atHome(ann, ben);
  await ann.press('KeyF');
  await ann.until('sees where friends are found', () => document.querySelector('.crew.on')?.dataset.tab === 'add');
  check('somebody without friends can type at once', await ann.see(() => document.activeElement?.name === 'mate'));
  await ann.type(`ben ${stamp}`);
  await ann.until('finds a pilot by name', () => document.querySelector('.crew .mate .deed')?.textContent === 'Add friend');
  check('exactly one has that name', await ann.see(() => document.querySelectorAll('.crew .mate').length) === 1);
  await ann.shot('friends-1-found');
  await ann.hit('.crew .mate .deed');
  await ann.until('has asked', () => document.querySelector('.crew .mate .deed')?.textContent === 'Pending');
  check('and says to whom the request went', await ann.text('.crew-says') === `Friend request sent to Ben ${stamp}`, await ann.text('.crew-says'));
  await ben.until('is asked', () => document.querySelector('.knock.is-asked .deed'));
  check('the card says what it is about', new RegExp(`Ann ${stamp} wants to be your friend Y Accept N Ignore$`).test(await ben.text('.knock')), await ben.text('.knock'));
  await ben.shot('friends-2-asked');
  await ben.press('KeyN');
  await ben.until('has put it off', () => !document.querySelector('.knock'));
  check('what was put off waits behind the button in the corner', await ben.text('.corner .to-friends .badge') === '1', await ben.text('.corner'));
  await ben.hit('.corner .to-friends');
  await ben.until('sees the request', () => document.querySelector('.crew.on')?.dataset.tab === 'asks' && document.querySelector('[data-act="friend-accept"]'));
  await ben.hit('[data-act="friend-accept"]');
  for (const p of [ann, ben]) await p.until('has a friend', () => game.friends.friends.length === 1);
  await ann.until('is told', () => document.querySelector('.knock.is-friend'));
  await ann.hit('.crew [data-tab="list"]');
  await ann.until('sees that they are here', () => /Online/.test(document.querySelector('.crew .mate')?.textContent));
  check('and could invite them', /Invite/.test(await rowOf(ann)), await rowOf(ann));
  // Ben opens a lobby, and Ann follows.
  await ben.press('Escape');
  await ben.press('Digit3');
  await ben.hit('.door-create');
  await ben.until('is in a lobby', inLobby);
  await ann.until('sees it', () => /Custom lobby \u00b7 1\/8/.test(document.querySelector('.crew .mate')?.textContent));
  await ann.shot('friends-3-in-a-lobby');
  await ann.hit('[data-act="friend-join"]');
  await ann.until('is in the lobby', inLobby);
  check('it is the same lobby', await ann.see(() => game.race.room.code) === await ben.see(() => game.race.room.code));
  for (const p of [ann, ben]) await p.until('sees a friend at the other seat', () => document.querySelectorAll('.lobby .seat .bond.is-friend').length === 1);
  await ann.shot('friends-4-together');
  await ann.press('KeyF');
  await ann.until('sees who is with them', () => /In your lobby/.test(document.querySelector('.crew .mate')?.textContent));
  // Two presses take a friend off the list, on both sides.
  await ann.hit('.crew .mate-who');
  await ann.hit('[data-act="friend-remove"]');
  check('one press asks again', await ann.text('[data-act="friend-remove"]') === 'Confirm?' && await ann.see(() => game.friends.friends.length) === 1);
  await ann.hit('[data-act="friend-remove"]');
  for (const p of [ann, ben]) await p.until('has no friend any more', () => !game.friends.friends.length);
  await ben.until('sees a stranger at the other seat', () => document.querySelector('.lobby .seat button.bond.is-new'));
  // The code works as well, however it is typed.
  await ann.hit('.crew [data-tab="add"]');
  await ann.hit('.crew [name="mate"]');
  const code = await ben.see(() => game.friends.code);
  await ann.see(() => { document.querySelector('.crew [name="mate"]').value = ''; });
  await ann.type(` ${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`);
  await ann.until('sees that this is a whole code', () => document.querySelector('.add-send').textContent === 'Send request' && !document.querySelector('.add-send').classList.contains('is-idle'));
  await ann.shot('friends-5-by-code');
  await ann.hit('.add-send');
  await ben.until('is asked again', () => document.querySelector('.knock.is-asked'));
  await ben.press('KeyY');
  for (const p of [ann, ben]) await p.until('has a friend again', () => game.friends.friends.length === 1);
}

async function invite() {
  const [ann, ben] = await signedIn('invite', 'Ann', 'Ben');
  await atHome(ann, ben);
  await befriended(ann, ben);
  // From the title it opens a lobby for both.
  await ann.press('KeyF');
  await ann.hit('[data-act="friend-invite"]');
  await ann.until('is in a new lobby', inLobby);
  await ben.until('is invited', () => document.querySelector('.knock.is-invite.is-room .deed'));
  await ben.shot('invite-1-card');
  check('the card says who and where', /^Game invite \d+s Ann Custom lobby \u00b7 1\/8 Y Join N Decline$/i.test(await ben.text('.knock')), await ben.text('.knock'));
  check('and it takes no focus', await ben.see(() => !document.querySelector('.knocks').contains(document.activeElement)));
  await ben.hit('[data-act="knock-no"]');
  await ann.until('hears the no', () => /Ben declined your invite/.test(document.querySelector('.knock')?.textContent));
  check('a no leaves nothing behind', await ben.see(() => game.friends.invites.length === 0 && document.querySelector('.menu').dataset.view === 'title'));
  await ann.press('KeyF');
  await ann.until('sees it in the list', () => /Declined/.test(document.querySelector('.crew .mate')?.textContent));
  await ann.press('Escape');
  // The button on top of the lobby and the row under the players lead to the list, with the way into this lobby over it.
  for (const way of ['.lobby .call-friends', '.lobby .seat-call']) {
    await ann.until('is back in the lobby', () => !document.querySelector('.crew.on'));
    await ann.hit(way);
    await ann.until(`sees into what ${way} invites`, (code) => document.querySelector('.crew.on .here-title')?.textContent === 'Invite to custom lobby' && document.querySelector('.here-seats').textContent === '1/8 seats' && document.querySelector('.crew-code').textContent === code, await ann.see(() => game.race.room.code));
    await ann.press('Escape');
  }
  await ann.press('Escape', 'Escape');
  await ann.until('is out of the lobby', () => !game.race.room);
  // The other way round: into a party of Ranked that is closed for everybody else, by its free place.
  await ben.press('Digit2');
  await ben.until('is in Ranked', () => game.race.party);
  await ben.hit('.modes [data-mode="team"]');
  await ben.until('flies with a team', () => game.race.party.mode === 'team');
  await ben.hit('.door-switch');
  await ben.until('has a closed party', () => !game.race.party.open);
  await ben.hit('.flag-slot');
  await ben.until('sees who could come', () => document.querySelector('.crew.on [data-act="friend-invite"]') && document.querySelector('.here-title').textContent === 'Invite to Ranked 3v3 party');
  await ben.shot('invite-2-party');
  await ben.hit('[data-act="friend-invite"]');
  await ben.until('has invited', () => /Invited/.test(document.querySelector('.crew .mate')?.textContent));
  await ann.until('is invited', () => document.querySelector('.knock.is-invite.is-party'));
  await ann.press('KeyY');
  for (const p of [ann, ben]) await p.until('is in the party together', () => game.race.party?.members.length === 2);
  check('the party is still closed', await ben.see(() => game.race.party.open) === false);
  await ben.until('sees them in the list', () => /In your party/.test(document.querySelector('.crew .mate')?.textContent));
  await ann.shot('invite-3-together');
}

async function flight() {
  const [ann, ben] = await signedIn('flight', 'Ann', 'Ben');
  await atHome(ann, ben);
  await befriended(ann, ben);
  await ben.see(() => game.play(1));
  await ben.until('flies', () => game.state.mode === 'playing' && document.querySelector('.soar-ui').dataset.screen === 'game');
  await ann.press('KeyF');
  await ann.until('sees that', () => document.querySelector('.crew .mate'));
  await ann.hit('[data-act="friend-invite"]');
  await ann.until('is in a lobby', inLobby);
  await ben.until('gets a word about it', () => document.querySelector('.knock.is-passing'));
  check('it says where the invitation waits', await ben.text('.knock') === 'Ann invited you Press F after the race', await ben.text('.knock'));
  await ben.shot('flight-1-passing');
  check('there is nothing to press while flying', await ben.see(() => !document.querySelector('.knock button') && getComputedStyle(document.querySelector('.knock')).pointerEvents === 'none'));
  await ben.press('KeyY');
  await wait(300);
  check('and the keys are for the flight', await ben.see(() => game.state.mode === 'playing' && !game.race.room && game.friends.invites.length === 1));
  await ben.see(() => game.menu());
  await ben.until('finds the card on the way back', () => document.querySelector('.knock.is-invite:not(.is-passing) [data-act="knock-yes"]'));
  await ben.shot('flight-2-after');
  await ben.hit('[data-act="knock-yes"]');
  await ben.until('is in the lobby', inLobby);
  for (const p of [ann, ben]) await p.until('has company', () => game.race.room?.players.filter((q) => !q.bot).length === 2);
}

async function seats() {
  const [ann, ben] = await signedIn('seats', 'Ann', 'Ben'), gus = await Person.make('Gus');
  crews.get('seats').push(gus);
  await ann.see(() => game.race.act('create'));
  await ann.until('is in a lobby', inLobby);
  const room = await ann.see(() => game.race.room.code);
  await Promise.all([ben, gus].map((p) => p.go(`/?room=${room}`)));
  for (const p of [ann, ben, gus]) await p.until('sees all three', () => game.race.room?.players.filter((q) => !q.bot).length === 3);
  await ann.until('could ask Ben', () => document.querySelectorAll('.lobby .seat button.bond.is-new').length === 1);
  check('a guest has no mark, and sees none', await gus.see(() => !document.querySelector('.lobby .bond')));
  await ann.shot('seats-1-strangers');
  await ann.hit('.lobby .bond.is-new');
  await ann.until('has asked', () => document.querySelector('.lobby .bond.is-outgoing'));
  await ben.until('sees who asks, in gold', () => document.querySelector('.lobby button.bond.is-incoming') && document.querySelector('.knock.is-asked'));
  await ben.shot('seats-2-asked');
  await ben.hit('.lobby .bond.is-incoming');
  for (const p of [ann, ben]) await p.until('sees a friend there', () => document.querySelector('.lobby .bond.is-friend') && game.friends.friends.length === 1);
  // With a finger Google opens in the same tab, and leads back to the same seat.
  await gus.size('portrait');
  await gus.until('is in the lobby on a phone', inLobby);
  const seat = await gus.see(() => game.race.id);
  await gus.hit('.lobby .to-friends');
  await gus.until('reads what an account is for', () => document.querySelector('.crew.on .google'));
  await gus.follow('.crew .google');
  await gus.until('is signed in', () => game.account.state === 'in');
  await gus.until('is in a lobby again', inLobby);
  check('signing in on a phone leads back to the same seat', await gus.see(() => game.race.room.code) === room && await gus.see(() => game.race.id) === seat, await gus.see(() => [game.race.room.code, game.race.id]));
  await gus.shot('seats-3-back');
  await ann.until('could ask them now', () => document.querySelector('.lobby .bond.is-new'));
}

// The list with something on each tab, and a card, on every size of screen. Nothing may lie on what can be pressed.
async function drawer() {
  const [ann, ben] = await signedIn('drawer', 'Ann', 'Ben');
  await atHome(ann, ben);
  await befriended(ann, ben);
  // Each of them looks at half of the sizes.
  await Promise.all([ann, ben].map(async (p, i) => {
    for (const size of CHATS.filter((_, n) => n % 2 === i)) {
      await p.size(size);
      await wait(250);
      await p.hit('.corner .to-friends');
      await p.until('opens the list', () => document.querySelector('.crew.on'));
      for (const tab of ['list', 'asks', 'add']) {
        await p.hit(`.crew [data-tab="${tab}"]`);
        await wait(450);
        const under = await p.covered('.crew.on .crew-in :is(button, input)');
        check(`friends ${size}: a hand gets to everything on ${tab}`, !under.length, under);
        await p.shot(`drawer-${size}-${tab}`);
      }
      await p.hit('.crew [data-act="close"]');
    }
  }));
  // One invitation, while the window changes around it.
  await ben.see((id) => game.race.act('host', { to: id }), await ann.see(() => game.account.id));
  await ann.until('is invited', () => document.querySelector('.knock.is-invite .deed'));
  for (const size of CHATS) {
    await ann.size(size);
    await wait(300);
    const under = await ann.covered('.knock .deed');
    check(`friends ${size}: a hand gets to both answers of an invitation`, await ann.shown('.knock .deed') && !under.length, under);
    await ann.shot(`drawer-${size}-card`);
  }
  await ben.see(() => game.race.act('leave'));
  await ann.until('loses the card with the lobby', () => !document.querySelector('.knock') && !game.friends.invites.length);
}

// ---- the shop ----

async function shop() {
  const [ann] = await signedIn('shop', 'Ann');
  await ann.press('Escape', 'Digit5');
  await ann.until('is in the shop', () => document.querySelector('.menu').dataset.view === 'shop' && game.account.wallet.coins !== null);
  const coins = await ann.see(() => game.account.wallet.coins);
  check('a new pilot has something to spend', coins === 600, coins);
  await ann.hit('.shelves [role="tab"][data-id="scarf"]');
  const good = await ann.see(() => { const [, key, price] = [...document.querySelectorAll('.good')].map((n) => [n, n.dataset.id, Number(n.innerText.replace(/\D/g, ''))]).filter(([, , cost]) => cost && cost <= 600)[0]; return { key, price }; });
  await ann.hit(`.good[data-id="${good.key}"]`);
  check('whatever is looked at is on the courier, and not theirs yet', await ann.see((id) => game.profile.look.scarf !== id, good.key.split(':')[1]));
  await ann.hit('[data-act="shop-buy"]');
  await ann.shot('shop-1-sure');
  await ann.hit('[data-act="shop-sure"]');
  await ann.until('owns it', (key) => game.account.wallet.owned.includes(key), good.key);
  check('it cost what stood on it', await ann.see(() => game.account.wallet.coins) === coins - good.price, good);
  await ann.shot('shop-2-new');
  await ann.hit('[data-act="shop-wear"]');
  await ann.until('wears it', (id) => game.profile.look.scarf === id, good.key.split(':')[1]);
  await wait(2200);
  await ann.go('/?open=shop');
  await ann.until('still owns and wears it after a reload', ([key, id]) => game.account.state === 'in' && game.account.wallet.owned.includes(key) && game.profile.look.scarf === id, [good.key, good.key.split(':')[1]]);
  // What is locked in the profile leads to its place in the shop.
  await ann.press('Escape', 'Digit4');
  await ann.until('is in the profile', () => document.querySelector('.menu').dataset.view === 'profile');
  await ann.hit('.tabs [data-tab="look"]');
  await ann.hit('.part[data-id="crest"]');
  const locked = await ann.see(() => { const tile = document.querySelector('.tiles:not([hidden]) .tile.is-locked'); return tile?.dataset.key; });
  need('a crest from the shop is locked', locked);
  await ann.hit(`.tiles:not([hidden]) .tile[data-key="${locked}"]`);
  await ann.until('is at its place in the shop', (key) => document.querySelector('.menu').dataset.view === 'shop' && document.querySelector('.good.is-seen')?.dataset.id === key, locked);
  await ann.press('Escape');
  check('and Escape leads back to the profile', (await ann.screen()).view === 'profile', await ann.screen());
}

const groups = { lobby, party, match, verdict, friends, invite, flight, seats, drawer, shop }, chosen = args.length ? args : Object.keys(groups), unknown = chosen.filter((name) => !groups[name]);
if (unknown.length) { console.log(`no group ${unknown.join(', ')}. There are ${Object.keys(groups).join(', ')}`); await browser.close(); process.exit(2); }
// Every page has a world of its own to draw, and a graphics card can do with about six of them.
const queue = [...chosen];
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let name; (name = queue.shift());) {
    await groups[name]().catch((e) => check(`${name} ran to the end`, false, e.message));
    await Promise.all((crews.get(name) ?? []).map((p) => p.page.browserContext().close()));
  }
}));
await browser.close();
console.log(`${passes} passed, ${failures} failed`);
process.exit(failures ? 1 : 0);
