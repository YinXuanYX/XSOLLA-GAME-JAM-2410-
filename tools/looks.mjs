// Pictures of a courier in the game's own light, all taken at once from one browser.
// NO_HMR=1 npx vite --port 3177 --strictPort --host 127.0.0.1
// node tools/looks.mjs <out folder> <skin,skin...> [sheet,sheet...] [--port 3177] [--more "crest=horns&team=2"] [--tag name]
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

// What to look at: the page of dev/avatar.html, and the size of the picture.
const SHEETS = {
  room: ['sheet=idle&views=frontq,three,left&cols=3&air=dawn&quality=ultra&studio=1&settle=12', 1800, 900],
  head: ['sheet=idle&views=face,nape&cols=2&air=dawn&quality=ultra&studio=1&settle=12', 1600, 900],
  detail: ['sheet=idle&views=chest,pack,hand,feet&cols=4&air=dawn&quality=ultra&studio=1&settle=12', 2000, 700],
  flight: ['sheet=dive,left,turn,fall,release,burst&views=near&cols=3&air=dawn&quality=high&settle=12', 1800, 1000],
  dark: ['sheet=dive,left,fall&views=near&cols=3&air=night&quality=high&settle=12', 1800, 600],
  low: ['sheet=idle&views=frontq,three&cols=2&air=dawn&quality=low', 1200, 800],
  fabrics: ['fabrics&air=dawn&quality=ultra&studio=1', 2000, 1200],
  lowair: ['sheet=dive,left,fall&views=near&cols=3&air=dawn&quality=low', 1800, 600],
};

const [out, skins, which = 'room,head,flight'] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !all[i - 1]?.startsWith('--'));
const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
  headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])],
});
const jobs = skins.split(',').flatMap((skin) => which.split(',').map((sheet) => [skin, sheet]));
async function work() {
  for (let job; (job = jobs.shift());) {
    const [skin, sheet] = job, [query, width, height] = SHEETS[sheet], context = await browser.createBrowserContext(), page = await context.newPage(), file = join(out, `${skin}_${sheet}${opt('tag') ? `_${opt('tag')}` : ''}.png`);
    page.on('console', (m) => ['error', 'warning'].includes(m.type()) && !/GL Driver|GPU stall/.test(m.text()) && console.log(`[${skin} ${sheet}]`, m.text().slice(0, 1600)));
    page.on('pageerror', (e) => console.log(`[${skin} ${sheet}]`, e.stack ?? e.message));
    await page.setViewport({ width, height });
    try {
      await page.goto(`http://127.0.0.1:${opt('port', 3177)}/dev/avatar.html?dpr=1&skin=${skin}&${query}&${opt('more', '')}`, { waitUntil: 'load' });
      await page.waitForFunction(() => window.__ready, { timeout: 60000 });
      await page.screenshot({ path: file });
      console.log(file);
    } catch (e) { console.log(`[${skin} ${sheet}] no picture:`, e.message); }
    await context.close();
  }
}
await Promise.all([work(), work(), work()]);
await browser.close();
