// The game starts with the menus and brings the world after them. This checks what a player can do in between.
// npx vite --port 3105 --strictPort
// node tools/start.mjs [names of checks] [--url http://127.0.0.1:3105/]
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const args = process.argv.slice(2), opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const url = opt('url', 'http://127.0.0.1:3105/');
const executablePath = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const launch = (...more) => puppeteer.launch({ executablePath, headless: 'new', defaultViewport: { width: 1280, height: 720 }, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...more] });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const isGame = (request) => /\/main(-[\w-]+)?\.js/.test(new URL(request.url()).pathname);

// Opens a page whose world comes `late` milliseconds after its menus, or never.
async function visit(browser, query = '', { late = 900, settings = { quality: 'low' }, seen = [] } = {}) {
  const page = await (await browser.createBrowserContext()).newPage();
  page.on('pageerror', (e) => seen.push(e.message));
  await page.evaluateOnNewDocument((s) => { if (!localStorage.getItem('soar.v5')) localStorage.setItem('soar.v5', JSON.stringify({ settings: s })); }, settings);
  await page.setRequestInterception(true);
  page.on('request', async (r) => { if (!isGame(r)) return r.continue(); if (late === null) return r.abort(); await wait(late); r.continue().catch(() => {}); });
  await page.goto(url + query, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.soar-ui', { timeout: 20000 });
  return page;
}
const now = (page) => page.evaluate(() => ({ world: Boolean(window.game?.state.up), mode: window.game?.state.mode, map: window.game?.state.level?.course.id, screen: document.querySelector('.soar-ui')?.dataset.screen, view: document.querySelector('.menu').dataset.view,
  cover: document.getElementById('boot')?.className ?? 'gone', veil: document.querySelector('.veil').classList.contains('is-on'), focus: document.activeElement?.dataset?.act ?? null, light: window.game?.pipeline.quality.light, notice: document.querySelector('.gpu-notice')?.textContent ?? null }));
const until = (page, test, ...given) => page.waitForFunction(test, { timeout: 40000, polling: 50 }, ...given);
const up = (page) => until(page, () => window.game?.state.up && !document.getElementById('boot'));

const checks = {
  async 'the menus answer before there is a world'(browser, seen) {
    const page = await visit(browser, '', { seen });
    assert.deepEqual((({ screen, view, cover, focus }) => ({ screen, view, cover, focus }))(await now(page)), { screen: 'menu', view: 'title', cover: 'behind', focus: 'courses' });
    await page.keyboard.press('Enter');
    let at = await now(page);
    assert.ok(!at.world && at.view === 'courses', 'Play opens the courses at once');
    await page.keyboard.press('Escape');
    await up(page);
    at = await now(page);
    assert.ok(at.view === 'title' && at.mode === 'menu' && at.map === 1, 'the title is still there when the world comes');
    return page;
  },
  async 'a map picked early is the one that starts'(browser, seen) {
    const page = await visit(browser, '', { seen });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Digit2');
    const early = await now(page);
    assert.ok(!early.world && early.veil, 'the cover comes at once');
    await until(page, () => window.game?.state.mode === 'playing' && !document.getElementById('boot'));
    const at = await now(page);
    assert.ok(at.map === 2 && at.screen === 'game', JSON.stringify(at));
    await until(page, () => !document.querySelector('.veil').classList.contains('is-on'));
    return page;
  },
  async 'a link to a map goes straight there'(browser, seen) {
    const page = await visit(browser, '?course=3&auto=1', { seen });
    assert.equal((await now(page)).cover, '', 'the title does not show first');
    await until(page, () => window.game?.state.mode === 'playing' && !document.getElementById('boot'));
    assert.equal((await now(page)).map, 3);
    return page;
  },
  async 'a link to a lobby opens it before the world is there'(browser, seen) {
    const page = await visit(browser, '?room=QQQQ', { seen });
    assert.equal((await now(page)).cover, '');
    await until(page, () => document.getElementById('boot')?.classList.contains('behind') && !window.game.state.up);
    await up(page);
    return page;
  },
  async 'the way back from signing in leads to the profile'(browser, seen) {
    const page = await visit(browser, '?open=profile', { seen });
    let at = await now(page);
    assert.ok(at.view === 'profile' && at.cover === 'behind' && !at.world, JSON.stringify(at));
    assert.equal(await page.evaluate(() => location.search), '');
    await up(page);
    assert.ok(await page.evaluate(() => game.wardrobe.open), 'the courier is in the dressing room');
    await page.keyboard.press('Escape');
    assert.ok(!(await page.evaluate(() => game.wardrobe.open)), 'and leaves it again');
    return page;
  },
  async 'a profile left early stays closed'(browser, seen) {
    const page = await visit(browser, '', { seen });
    await page.keyboard.press('Digit4');
    assert.equal((await now(page)).view, 'profile');
    await page.keyboard.press('Escape');
    await up(page);
    await wait(100);
    assert.ok(!(await page.evaluate(() => game.wardrobe.open)));
    return page;
  },
  async 'settings changed early are used'(browser, seen) {
    const page = await visit(browser, '', { seen, settings: { quality: 'high' } });
    await page.evaluate(() => { document.querySelector('.to-settings').click(); document.querySelector('[data-key="quality"] [data-choice="low"]').click(); });
    await up(page);
    const at = await now(page);
    assert.ok(at.light, 'the world comes in Low');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('soar.v5')).settings.quality), 'low');
    return page;
  },
  async 'a game that does not arrive says so'(browser) {
    const page = await visit(browser, '', { late: null });
    await page.waitForSelector('.gpu-notice');
    const at = await now(page);
    assert.match(at.notice, /did not load.*Reload/s);
    await page.keyboard.press('Enter');
    assert.equal((await now(page)).view, 'courses', 'the menus still work');
    return page;
  },
  async 'a browser without 3D says so'() {
    const browser = await launch('--disable-3d-apis');
    try {
      const page = await visit(browser, '', { late: 0 });
      await page.waitForSelector('.gpu-notice');
      assert.match((await now(page)).notice, /hardware acceleration.*Reload/s);
    } finally { await browser.close(); }
  },
};

const wanted = Object.entries(checks).filter(([name]) => !args.length || args.some((a) => name.includes(a))), browser = await launch();
let failed = 0;
async function work() {
  for (let next; (next = wanted.shift());) {
    const [name, check] = next, seen = [], start = Date.now();
    let page;
    try { page = await check(browser, seen); assert.deepEqual(seen, [], 'errors on the page'); console.log(`ok   ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`); }
    catch (error) { failed++; console.log(`FAIL ${name}\n     ${error.message}`); }
    await page?.browserContext().close();
  }
}
try { await Promise.all([work(), work(), work()]); } finally { await browser.close(); }
console.log(failed ? `${failed} failed` : 'all good');
process.exitCode = failed ? 1 : 0;
