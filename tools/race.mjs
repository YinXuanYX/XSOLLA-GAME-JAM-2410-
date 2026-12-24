// Plays real races in real browsers against the race server of the dev site.
// npx vite --port 3105 --strictPort
// node tools/race.mjs [--people 3] [--races 1] [--map 5] [--url http://localhost:3105/] [--shots dir] [--every 8] [--quality low]
// --bare has the host switch power-ups and aim assist off first, and checks that nobody gets either.
// --trouble also cuts a connection mid race, sends in a latecomer, and makes someone quit.
// Every page is flown by a bot (?auto) and everyone writes in the chat before, during and after each race. The run fails on any
// page error, a stuck phase, browsers that disagree about the result, or a chat line that someone misses or sees twice.
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const people = Number(opt('people', 3)), races = Number(opt('races', 1)), map = Number(opt('map', 0)) || null;
const url = opt('url', 'http://localhost:3105/'), shots = opt('shots', null), every = Number(opt('every', 8)) * 1000;
const [width, height] = opt('size', '1280x720').split('x').map(Number);
if (shots) mkdirSync(shots, { recursive: true });

const chrome = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const browser = await puppeteer.launch({
  executablePath: chrome, headless: 'new', defaultViewport: null,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', `--window-size=${width},${height}`],
});
const problems = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function person(i) {
  // The first page draws at the quality under test. The others only need to take part.
  const context = await browser.createBrowserContext(), page = await context.newPage(), lead = i === 0;
  await page.setViewport(lead ? { width, height } : { width: 480, height: 270 });
  page.on('pageerror', (e) => problems.push(`page ${i}: ${(e.stack || e.message).slice(0, 500)}`));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/favicon|404/.test(m.text()) && problems.push(`page ${i} console: ${m.text().slice(0, 400)}`));
  await page.evaluateOnNewDocument((quality, name, color) => {
    localStorage.setItem('soar.v5', JSON.stringify({ settings: { quality } }));
    localStorage.setItem('soar.racer', JSON.stringify({ name, color }));
  }, lead ? opt('quality', 'high') : 'ultraLow', ['Ana', 'Ben', 'Caro', 'Dev', 'Eli', 'Fay', 'Gus', 'Hope'][i], i);
  await page.goto(`${url}?auto=${(0.95 - i * 0.12).toFixed(2)}&fixed`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
  return page;
}

const look = (page) => page.evaluate(() => {
  const { race, state } = game, { room } = race;
  return room && { code: room.code, phase: room.phase, round: room.round, stage: race.stage, map: room.map, place: race.live.place, order: race.order, s: Math.round(state.run.s), results: room.results, players: room.players.length, cup: room.cup, trip: race.link.trip };
});
const until = async (what, test, ms) => {
  const end = Date.now() + ms;
  while (Date.now() < end) { const seen = await test(); if (seen) return seen; await sleep(200); }
  problems.push(`timed out: ${what}`);
  throw new Error(`timed out: ${what}`);
};

// Everybody writes one line with the keyboard, then every page has to show each line exactly once.
const said = [];
async function chat(pages, when) {
  const fresh = await Promise.all(pages.map(async (page) => {
    const text = `${when} from ${await page.evaluate(() => game.race.me.name)}`;
    await page.keyboard.press('KeyT');
    if (!await page.evaluate(() => document.activeElement === document.querySelector('.chat input'))) problems.push(`T does not open the chat ${when}`);
    await page.keyboard.type(text);
    await page.keyboard.press('Enter');
    // In a race Enter gives the keys back, elsewhere the field keeps them until Esc.
    if (await page.evaluate(() => document.activeElement === document.querySelector('.chat input'))) await page.keyboard.press('Escape');
    if (await page.evaluate(() => document.activeElement === document.querySelector('.chat input'))) problems.push(`the chat keeps the keys ${when}`);
    return text;
  }));
  said.push(...fresh);
  await read(pages, when);
}
async function read(pages, when, wanted = said) {
  const counts = () => Promise.all(pages.map((page) => page.evaluate((list) => {
    const lines = [...document.querySelectorAll('.chat-log li[data-from]')].map((n) => [...n.childNodes].filter((c) => c.nodeType === 3).map((c) => c.data).join('').trim());
    return list.map((text) => lines.filter((line) => line === text).length);
  }, wanted)));
  let seen;
  for (const end = Date.now() + 4000; Date.now() < end; await sleep(100)) { seen = await counts(); if (seen.flat().every((n) => n)) break; }
  seen.forEach((row, i) => row.forEach((n, k) => { if (n !== 1) problems.push(`${when}: browser ${i + 1} shows "${wanted[k]}" ${n} times`); }));
}

// Everything that goes wrong in real rooms, in one race.
async function trouble(pages) {
  const [host, second, third] = pages, racing = async (page) => (await look(page))?.stage === 'race';
  await until('the race to begin', () => racing(second), 60000);
  await sleep(4000);
  const before = await look(second);
  await second.evaluate(() => game.race.link.socket.close());
  await until('the dropped racer to be back', async () => { const now = await look(second); return now?.stage === 'race' && now.trip !== undefined && (await second.evaluate(() => game.race.link.state)) === 'online'; }, 8000);
  await sleep(1500);
  await read([second], 'after the lost connection');
  const after = await look(second);
  if (after.s <= before.s) problems.push('the dropped racer lost their place on the course');
  const seat = await look(host);
  if (!seat.order.includes(await second.evaluate(() => game.race.id))) problems.push('the others no longer see the dropped racer');
  const late = await person(7);
  await late.evaluate((c) => game.race.enter(c), before.code);
  const guest = await until('the latecomer to watch', async () => { const now = await look(late); return now?.stage === 'watch' && (await late.evaluate(() => game.race.live.watching)) !== null && now; }, 25000).catch(() => null);
  if (guest) await read([late], 'for the latecomer');
  console.log(`  dropped at ${before.s} m, back at ${after.s} m. latecomer ${guest ? `watches from ${guest.s} m` : 'saw nothing'}`);
  await third.evaluate(() => game.race.act('leave'));
  await until('the quitter to be out', async () => (await look(third)) === null, 5000);
  pages.splice(pages.indexOf(third), 1);
  await late.close();
}

try {
  const pages = [];
  for (let i = 0; i < people; i++) pages.push(await person(i));
  const [host, ...guests] = pages;
  await host.evaluate(() => { game.race.enter(); game.race.act('create'); });
  const { code } = await until('a room', () => look(host), 10000);
  for (const page of guests) await page.evaluate((c) => game.race.enter(c), code);
  await until('everyone in the room', async () => (await Promise.all(pages.map((page) => page.evaluate(() => game.race.me && game.race.room.players.filter((p) => !p.bot).length)))).every((n) => n === people), 10000);
  const bare = process.argv.includes('--bare');
  if (bare) {
    for (const rule of ['items', 'assist']) await host.click(`.rule[data-rule="${rule}"] [data-level="off"]`);
    await until('everyone to hear the new rules', async () => (await Promise.all(pages.map((page) => page.evaluate(() => { const { items, assist } = game.race.room.allows; return !items && !assist; })))).every(Boolean), 5000);
  }
  let shot = 0;
  for (let n = 0; n < races; n++) {
    await until('the lobby', async () => (await look(host)).phase === 'lobby', 40000);
    if (shots) { await sleep(700); await host.screenshot({ path: `${shots}/${String(shot++).padStart(2, '0')}_lobby.png` }); }
    const { round } = await look(host);
    await chat(pages, `before race ${n + 1}`);
    if (map) for (const page of pages) await page.evaluate((m) => game.race.act('vote', { map: m }), map);
    // The same key for everyone: the guests get ready, then the host starts.
    for (const page of guests) if (pages.includes(page)) await page.keyboard.press('KeyR');
    await until('the guests to be ready', async () => (await host.evaluate(() => game.race.room.players.every((p) => p.bot || p.id === game.race.id || p.ready))), 5000);
    await host.keyboard.press('KeyR');
    let phase = 'lobby', last = Date.now(), seen = [];
    const follow = (what, test) => until(what, async () => {
      const now = await look(host);
      if (now.phase !== phase) { phase = now.phase; seen.push(phase); last = 0; }
      if (shots && Date.now() - last > every && ['draw', 'load', 'grid', 'race'].includes(phase)) { last = Date.now(); await host.screenshot({ path: `${shots}/${String(shot++).padStart(2, '0')}_${phase}.png` }); }
      return test(now);
    }, 200000);
    await follow('everyone to fly', async () => (await Promise.all(pages.map(look))).every((v) => v.stage === 'race'));
    if (bare) for (const page of pages) {
      const has = await page.evaluate(() => ({ relics: Boolean(game.race.relics), assisted: game.race.assist(1) > 0, slot: document.querySelector('.held').checkVisibility() }));
      if (has.relics || has.assisted || has.slot) problems.push(`a bare race still has ${JSON.stringify(has)}`);
    }
    await chat(pages, `in race ${n + 1}`);
    if (n === 0 && process.argv.includes('--trouble')) await trouble(pages);
    await follow('the results', (now) => now.phase === 'results' && now.round >= round);
    if (bare && (await Promise.all(pages.map((page) => page.evaluate(() => game.race.racer.relics.some(Boolean) || Boolean(game.race.racer.item))))).some(Boolean)) problems.push('someone took a relic in a bare race');
    await chat(pages, `after race ${n + 1}`);
    await sleep(2500);
    if (shots) await host.screenshot({ path: `${shots}/${String(shot++).padStart(2, '0')}_results.png` });
    const views = await Promise.all(pages.map(look)), tables = new Set(views.map((v) => JSON.stringify(v.results)));
    if (tables.size !== 1) problems.push('the browsers disagree about the results');
    console.log(`race ${n + 1} on map ${views[0].map}: ${seen.join(' > ')}, trip ${views.map((v) => Math.round(v.trip)).join('/')} ms`);
    console.log('  ' + views[0].results.map((r) => `${r.place}. #${r.id} ${r.time?.toFixed(2) ?? 'DNF'} +${r.gained}`).join('  '));
  }
} catch (e) { if (!problems.length) problems.push(e.stack); } finally { await browser.close(); }
if (problems.length) { console.log([...new Set(problems)].slice(0, 12).join('\n')); process.exit(1); }
console.log('ok');
