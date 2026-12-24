// Visits every map at every quality and prints any console error or warning. Needs the dev server, which reports shader errors.
// npx vite --port 3105 --strictPort, then: node tools/errors.mjs 3105 high,low 1,2,3,4,5,6,7,8,9,10,11,13 [metres along each map, default 30,900,1900]
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';
const [port, qualities, ids] = process.argv.slice(2);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync), headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'], defaultViewport: { width: 640, height: 360 } });
let bad = 0;
try {
  for (const quality of qualities.split(',')) {
    const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); let at = 'boot';
    page.on('pageerror', (e) => { bad++; console.log(quality, at, '[pageerror]', e.message); });
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/favicon|GPU stall|404/.test(m.text()) && (bad++, console.log(quality, at, m.text().slice(0, 350))));
    await page.evaluateOnNewDocument((q) => localStorage.setItem('soar.v5', JSON.stringify({ settings: { quality: q } })), quality);
    await page.goto(`http://localhost:${port}/?fixed`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
    for (const id of ids.split(',').map(Number)) { at = `map ${id}`; for (const s of (process.argv[5] ?? '30,900,1900').split(',').map(Number)) await page.evaluate((id, s) => { game.seek(id, s); game.pipeline.render(game.state.time); }, id, s); }
    await ctx.close();
  }
} finally { await browser.close(); }
console.log(bad ? `${bad} problems` : 'no errors');
