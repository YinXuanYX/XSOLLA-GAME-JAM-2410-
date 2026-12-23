// The same views of a map every time, from one page load, plus contact sheets.
// NO_HMR=1 npx vite --port 3123 --strictPort
// node tools/gallery.mjs <out folder> <id> <quality> [--every 250] [--at 0,300,900] [--views '[["name",s,r,u,yaw,pitch,fov]]'] [--pairs 500,1200] [--port 3123] [--size 1600x900]
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [out, id, quality] = process.argv.slice(2);
const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const list = (name) => opt(name, '').split(',').filter(Boolean).map(Number);
const [width, height] = opt('size', '1600x900').split('x').map(Number);
const COLUMNS = 3, CELL = 640;
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
  headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required', `--window-size=${width},${height}`], defaultViewport: { width, height },
});
try {
  const page = await browser.newPage();
  page.on('console', (m) => m.type() === 'error' && console.log('[error]', m.text().slice(0, 400)));
  // A page that breaks while it starts never gets ready, so there is nothing to wait for.
  const broken = new Promise((_, reject) => page.on('pageerror', (e) => { console.log('[pageerror]', e.stack ?? e.message); reject(new Error('The page broke while starting.')); }));
  broken.catch(() => {});
  await page.evaluateOnNewDocument((q) => localStorage.setItem('aerohook.v5', JSON.stringify({ settings: { quality: q } })), quality);
  await page.goto(`http://localhost:${opt('port', 3123)}/?course=${id}&fixed`, { waitUntil: 'load' });
  await Promise.race([broken, page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 })]);
  const length = await page.evaluate((id) => {
    document.querySelector('.ah-ui').style.display = 'none';
    game.view(id, 100);
    return game.state.level.track.length;
  }, Number(id));
  const jobs = [];
  if (opt('every')) { for (let s = 0; s < length - 40; s += Number(opt('every'))) jobs.push([`s${String(s).padStart(4, '0')}`, 'seek', s]); jobs.push(['finish', 'seek', length - 60]); }
  for (const s of list('at')) jobs.push([`s${String(s).padStart(4, '0')}`, 'seek', s]);
  for (const [name, ...a] of JSON.parse(opt('views', '[]'))) jobs.push([`v_${name}`, 'view', ...a]);
  for (const s of list('pairs')) for (const n of [0, 6, 60]) jobs.push([`p${s}_${n}`, 'bench', s, n]);
  const cells = [];
  for (const [name, call, ...args] of jobs) {
    const [url, small, info] = await page.evaluate((id, call, args, cell) => {
      const info = game[call === 'bench' && !args[1] ? 'seek' : call](id, ...args), canvas = game.renderer.domElement;
      game.pipeline.render(game.state.time);
      const c = document.createElement('canvas');
      c.width = cell; c.height = Math.round(cell * canvas.height / canvas.width);
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(canvas, 0, 0, c.width, c.height);
      const url = canvas.toDataURL('image/jpeg', 0.93);
      return [url, c.toDataURL('image/jpeg', 0.92), { s: Math.round(game.state.run.s), speed: Math.round(info.speed ?? 0), calls: info.calls, triangles: info.triangles }];
    }, Number(id), call, args, CELL);
    writeFileSync(join(out, `${id}_${quality}_${name}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
    cells.push([`${name} s${info.s}`, small]);
    console.log(name, JSON.stringify(info));
  }
  for (let i = 0; i < cells.length; i += 9) {
    const url = await page.evaluate(async (cells, columns, cell) => {
      const images = await Promise.all(cells.map(([, src]) => new Promise((r) => { const m = new Image(); m.onload = () => r(m); m.src = src; })));
      const h = images[0].height, c = document.createElement('canvas');
      c.width = columns * cell; c.height = Math.ceil(cells.length / columns) * h;
      const g = c.getContext('2d');
      g.font = '20px monospace';
      images.forEach((m, k) => { const x = (k % columns) * cell, y = Math.floor(k / columns) * h; g.drawImage(m, x, y); g.fillStyle = '#000'; g.fillRect(x, y, 170, 26); g.fillStyle = '#fff'; g.fillText(cells[k][0], x + 6, y + 19); });
      return c.toDataURL('image/jpeg', 0.9);
    }, cells.slice(i, i + 9), COLUMNS, CELL);
    writeFileSync(join(out, `${id}_${quality}_${opt('sheet', 'sheet')}${i / 9}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log('length', length);
} finally { await browser.close(); }
