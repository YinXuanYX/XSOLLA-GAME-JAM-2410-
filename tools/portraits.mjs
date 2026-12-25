// Takes the pictures of the skins for the wardrobe, in the light of the dressing room.
// NO_HMR=1 npx vite --port 3177 --strictPort --host 127.0.0.1
// node tools/portraits.mjs [skin...] [--port 3177]
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { SKINS, outfitOf } from '../src/net/looks.js';

const args = process.argv.slice(2), at = args.indexOf('--port'), port = at < 0 ? 3177 : args.splice(at, 2)[1];
const jobs = SKINS.map((s) => s.id).filter((id) => !args.length || args.includes(id)), out = new URL('../public/skins/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
  headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])], defaultViewport: { width: 480, height: 540 },
});
async function work() {
  const page = await browser.newPage();
  for (let id; (id = jobs.shift());) {
    // The courier's helmet is the smallest of all, so the camera goes closer.
    await page.goto(`http://127.0.0.1:${port}/dev/avatar.html?dpr=1&skin=${id}&sheet=idle&views=card&cols=1&air=room&quality=ultra&studio=1&settle=24&plain${outfitOf(id) === 'courier' ? '&fov=18.8' : ''}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__ready, { timeout: 60000 });
    // Taken twice as large and then halved, so that the edges are smooth.
    const data = await page.evaluate(() => {
      const small = Object.assign(document.createElement('canvas'), { width: 240, height: 270 }), g = small.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(document.querySelector('canvas'), 0, 0, 240, 270);
      return small.toDataURL('image/webp', 0.86);
    });
    writeFileSync(new URL(`${id}.webp`, out), Buffer.from(data.split(',')[1], 'base64'));
    console.log(id);
  }
}
try { await Promise.all([work(), work()]); } finally { await browser.close(); }
