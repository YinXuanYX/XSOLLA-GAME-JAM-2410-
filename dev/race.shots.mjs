// Shoots many preview screens from one browser.
// node dev/race.shots.mjs <directory> <name>=<query>[@WxH[t]] ...   t: a touch device with a notch
// A query starting with "/" is a path on the dev server, so other pages work too. URL sets the server.
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const [out, ...jobs] = process.argv.slice(2);
const base = process.env.URL || 'http://localhost:3118';
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
].find(existsSync);
mkdirSync(out, { recursive: true });

const browser = await puppeteer.launch({ executablePath: chrome, headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])] });
try {
  const page = await browser.newPage();
  const cdp = await page.createCDPSession();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log(`[${m.type()}]`, m.text().slice(0, 600)));
  page.on('pageerror', (e) => console.log('[pageerror]', e.stack || e.message));
  for (const job of jobs) {
    const [name, spec] = [job.slice(0, job.indexOf('=')), job.slice(job.indexOf('=') + 1)];
    const [, query, w = 1600, h = 900, touch] = /^(.*?)(?:@(\d+)x(\d+)(t)?)?$/.exec(spec);
    const wait = Number(/[?&]wait=(\d+)/.exec(query)?.[1] ?? 1500);
    const width = Number(w), height = Number(h);
    await page.setViewport({ width, height, deviceScaleFactor: touch ? 2 : 1, isMobile: Boolean(touch), hasTouch: Boolean(touch) });
    const insets = !touch || Math.max(width, height) !== 844 ? {} : width > height ? { left: 47, right: 47, bottom: 21, top: 0 } : { left: 0, right: 0, bottom: 34, top: 47 };
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets });
    await page.goto(base + (query.startsWith('/') ? query : `/dev/race.html?${query}`) + (touch ? '&input=touch' : ''), { waitUntil: 'load' });
    await new Promise((r) => setTimeout(r, wait));
    await page.screenshot({ path: join(out, `${name}.png`) });
  }
} finally {
  await browser.close();
}
