// Renders the home screen icons in public/ from the favicon in index.html.
// node tools/icons.mjs
import puppeteer from 'puppeteer-core';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const svg = decodeURIComponent(/href="data:image\/svg\+xml,([^"]+)"/.exec(readFileSync(new URL('index.html', root), 'utf8'))[1]);
// Phones cut these icons to their own shape, so the colour fills the square and the hooks shrink clear of the edge.
const filled = (scale) => svg.replace(" rx='7'", '').replace(/<path.*(?=<\/svg>)/, (hooks) => `<g transform='translate(16 16) scale(${scale}) translate(-16 -16)'>${hooks}</g>`);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
});
const page = await browser.newPage();
for (const [name, size, image] of [['icon-192', 192, svg], ['icon-512', 512, svg], ['icon-maskable-512', 512, filled(0.76)], ['apple-touch-icon', 180, filled(0.86)]]) {
  await page.setViewport({ width: size, height: size });
  await page.setContent(`<style>body { margin: 0; } svg { display: block; width: 100vw; }</style>${image}`);
  await page.screenshot({ path: fileURLToPath(new URL(`public/${name}.png`, root)), omitBackground: true });
}
await browser.close();
