// Flies courses alone the way a player gets there: hover the card, start it, finish, retry, back to the menu.
// npx vite --port 3105 --strictPort
// node tools/solo.mjs [ids, default 5 6 7 8 9 10 11 12 13] [--port 3105] [--shots folder]
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const port = opt('port', 3105), shots = opt('shots', null), ids = args.length ? args.map(Number) : [5, 6, 7, 8, 9, 10, 11, 12, 13];
if (shots) mkdirSync(shots, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function fly(id) {
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
    headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 960, height: 540 },
  });
  const faults = [];
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => faults.push(e.message));
    // Changing the song stops the download of the last one, which is no fault. A missing file still shows as a console error.
    page.on('requestfailed', (r) => { const why = r.failure()?.errorText; if (why !== 'net::ERR_ABORTED' || !r.url().includes('/audio/music/')) faults.push(`${why} ${r.url()}`); });
    page.on('console', (m) => m.type() === 'error' && faults.push(m.text().slice(0, 300)));
    await page.evaluateOnNewDocument(() => { if (!localStorage.getItem('soar.v5')) localStorage.setItem('soar.v5', JSON.stringify({ settings: { quality: 'low' } })); });
    const open = async () => {
      await page.goto(`http://localhost:${port}/?auto=1`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
    };
    const shot = (name) => shots && page.screenshot({ path: `${shots}/${id}_${name}.png` });
    const now = () => page.evaluate(() => { const { state, save } = game, { run } = state; return { mode: state.mode, id: state.level.course.id, race: state.level.course.race, state: run.state, time: run.time, rides: run.rides?.length ?? 0, solo: run.solo, ghost: Boolean(state.ghost), records: Object.keys(save.records) }; });
    await open();
    // Play has the focus on the title.
    await page.keyboard.press('Enter');
    // Arrow keys to the card, so the preview flies the map first.
    await page.waitForSelector('.course.is-focus');
    for (let i = 0; i < 12 && (await page.$eval('.course.is-focus', (n) => Number(n.dataset.id))) !== id; i++) await page.keyboard.press('ArrowRight');
    await page.waitForFunction((id) => game.state.level.course.id === id, { timeout: 20000 }, id);
    await wait(900);
    await shot('menu');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => game.state.mode === 'playing', { timeout: 20000 });
    const start = await now();
    assert.equal(start.id, id);
    if (start.race) assert.ok(start.solo, 'a race map flown alone must use the solo race rules');
    assert.equal(start.time, 0, 'the clock ran before the first hook');
    const seen = await page.evaluate(() => { const { run } = game.state, emit = run.emit.bind(run); window.seen = {}; run.emit = (type, data) => { window.seen[type] = (window.seen[type] ?? 0) + 1; emit(type, data); }; return true; });
    assert.ok(seen);
    await wait(9000);
    await shot('flying');
    // Under the clock: the medal in reach on a first run, the gap to the best one on the next.
    const under = () => page.evaluate(() => ({ live: document.querySelector('.hud .under').classList.contains('is-live'), text: document.querySelector('.hud .gap').textContent, ghost: !document.querySelector('.hud .is-ghost').hidden, rings: document.querySelectorAll('.hud .way-gates i').length }));
    const says = async (what) => { await page.waitForFunction(() => document.querySelector('.hud .under').classList.contains('is-live'), { timeout: 8000 }); const now = await under(); assert.match(now.text, what); return now; };
    const first = await says(/^(Author|Gold|Silver|Bronze) pace$/);
    assert.ok(!first.ghost && first.rings > 5, JSON.stringify(first));
    await page.waitForFunction(() => game.state.mode === 'results', { timeout: 100000 });
    await wait(1200);
    await shot('results');
    const end = await now(), events = await page.evaluate(() => window.seen), at = await page.evaluate(() => game.state.run.flight.position.y);
    assert.ok(end.records.includes(String(await page.evaluate(() => game.state.level.course.slot ?? game.state.level.course.id))), 'no record was saved');
    const next = await page.evaluate(() => game.ui.result.nextCourseId);
    await wait(1500);
    assert.ok(Math.abs(at - await page.evaluate(() => game.state.run.flight.position.y)) < 0.5, 'the racer drifts behind the results');
    await page.keyboard.press('KeyR');
    await page.waitForFunction(() => game.state.mode === 'playing' && game.state.run.state === 'running', { timeout: 10000 });
    const again = await now();
    assert.ok(again.ghost, 'no ghost on the second run');
    assert.ok(again.time < 3, 'the clock was not reset');
    await wait(5000);
    const second = await says(/^[+\u2212]?\d+\.\d$/);
    assert.ok(second.ghost, 'the best run is not on the course bar');
    await shot('again');
    await page.evaluate(() => game.menu());
    await wait(600);
    const back = await now();
    assert.equal(back.mode, 'menu');
    assert.equal(back.id, id, 'the title should keep flying the map you left');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => document.querySelector('.menu').dataset.view === 'title', { timeout: 5000 });
    assert.equal(await page.$eval('.flying b', (n) => n.textContent), await page.evaluate(() => game.state.level.course.name), 'the title should name the course the bot flies');
    await shot('back');
    assert.deepEqual(faults, []);
    return `course ${id}: ${end.time.toFixed(2)} s, ${first.text}, then ${second.text}, next ${next}, ${JSON.stringify(events)}`;
  } finally { await browser.close(); }
}

const results = await Promise.allSettled(ids.map(fly));
for (const [i, r] of results.entries()) console.log(r.status === 'fulfilled' ? `ok   ${r.value}` : `FAIL course ${ids[i]}: ${r.reason.message}`);
process.exitCode = results.some((r) => r.status === 'rejected') ? 1 : 0;
