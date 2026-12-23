// Bakes the light of Small Wonder. Run it again after changing anything that stands still in the house.
// npx vite --port 3105 --strictPort
// node tools/house-light.mjs [--rays 512] [--port 3105]
import puppeteer from 'puppeteer-core';
import { existsSync, writeFileSync } from 'node:fs';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const out = new URL('../src/world/maps/house/', import.meta.url);
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
  headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--disable-gpu-watchdog'], protocolTimeout: 900000,
});
try {
  const page = await browser.newPage(), broken = new Promise((_, reject) => page.on('pageerror', (e) => reject(e)));
  broken.catch(() => {});
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 1500)));
  await page.goto(`http://localhost:${opt('port', 3105)}/dev/house-light.html?rays=${opt('rays', 512)}`, { waitUntil: 'load' });
  await Promise.race([broken, page.waitForFunction(() => window.baked, { timeout: 60000 })]);
  const { light, sun, said, stamp } = await Promise.race([broken, page.evaluate(() => window.baked)]);
  for (const [name, url] of Object.entries({ light, sun })) { const file = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(new URL(`${name}.webp`, out), file); console.log(`${name}.webp ${Math.round(file.length / 1024)} KB`); }
  writeFileSync(new URL('light.json', out), `${JSON.stringify({ stamp })}\n`);
  console.log(said.join('\n'));
} finally { await browser.close(); }
