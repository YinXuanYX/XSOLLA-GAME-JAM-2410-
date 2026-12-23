// Times two builds against each other: both open in one browser, taking many short turns, so other work on the machine hits both.
// npx vite build --outDir <a> and <b>, npx vite preview for each, then:
// node tools/versus.mjs http://localhost:3131/ http://localhost:3132/ low 1:420,3:2100 [rounds]
// `best` is the mean of the six quickest turns. A production build hides shader errors, so run tools/errors.mjs first.
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';
const [oldUrl, newUrl, quality, spots, rounds = 60] = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync), headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--window-size=1600,900', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'], defaultViewport: { width: 1600, height: 900 } });
try {
  const pages = [];
  for (const url of [oldUrl, newUrl]) {
    const ctx = await browser.createBrowserContext(), page = await ctx.newPage();
    page.on('pageerror', (e) => console.log('[pageerror]', e.message)); page.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
    await page.evaluateOnNewDocument((q) => localStorage.setItem('aerohook.v5', JSON.stringify({ settings: { quality: q } })), quality);
    await page.goto(`${url}?fixed`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
    pages.push(page);
  }
  for (const spot of spots.split(',')) {
    const [id, s] = spot.split(':').map(Number), took = [[], []];
    for (const page of pages) await page.evaluate((id, s) => { game.seek(id, s); }, id, s);
    for (let r = 0; r < Number(rounds); r++) for (const k of r % 2 ? [1, 0] : [0, 1]) took[k].push(await pages[k].evaluate(() => {
      const gl = game.renderer.getContext(), px = new Uint8Array(4), n = 6;
      const draw = () => { game.pipeline.render(game.state.time); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      for (let i = 0; i < 2; i++) draw();
      const t = performance.now(); for (let i = 0; i < n; i++) draw(); return (performance.now() - t) / n;
    }));
    const best = took.map((l) => l.slice().sort((a, b) => a - b).slice(0, 6).reduce((a, b) => a + b) / 6), mid = took.map((l) => l.slice().sort((a, b) => a - b)[l.length >> 1]);
    console.log(spot, `best ${best.map((v) => v.toFixed(2)).join(' -> ')} (${(best[1] / best[0]).toFixed(2)}x)  middle ${mid.map((v) => v.toFixed(2)).join(' -> ')} (${(mid[1] / mid[0]).toFixed(2)}x)`);
  }
} finally { await browser.close(); }
