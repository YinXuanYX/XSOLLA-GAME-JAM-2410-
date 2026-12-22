// Screenshot any page of the dev server on the real GPU.
// node tools/shot.mjs <url> <out.png> [--wait 2000] [--eval "js"] [--size 1600x900] [--count 1] [--every 500]
import puppeteer from 'puppeteer-core';
import { existsSync } from 'node:fs';

const [url, out] = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const [width, height] = opt('size', '1600x900').split('x').map(Number);
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
].find(existsSync);

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: 'new',
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required', `--window-size=${width},${height}`],
  defaultViewport: { width, height },
});
const page = await browser.newPage();
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 1200)));
page.on('pageerror', (e) => console.log('[pageerror]', e.stack || e.message));
await page.goto(url, { waitUntil: 'load' });
await new Promise((r) => setTimeout(r, Number(opt('wait', 2000))));
const script = opt('eval', '');
if (script) console.log('[eval]', JSON.stringify(await page.evaluate(script)));
const count = Number(opt('count', 1));
for (let i = 0; i < count; i++) {
  if (i) await new Promise((r) => setTimeout(r, Number(opt('every', 500))));
  await page.screenshot({ path: count > 1 ? out.replace(/\.png$/, `_${i}.png`) : out });
}
await browser.close();
