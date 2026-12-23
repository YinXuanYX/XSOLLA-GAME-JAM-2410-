// Takes the vote pictures for the lobby from the game itself.
// npx vite --port 3105 --strictPort
// node tools/pictures.mjs [id...]  (SOFTWARE=1 for SwiftShader)
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

// Where the bot stops, and how far the view turns from there. Or a moment, and where a free camera stands then.
const SHOTS = { 10: { time: 1.7, view: [35, 4, 9, 0, 0.08, 73] }, 1: [640, [0.1, 0.02]], 2: [470, [0.12, 0.16]], 3: [1090, [-0.1, 0.05]], 6: { time: 3, view: [1262, 0, 6, 0, 0.12, 75] }, 8: { time: 0.35, view: [948, 142, 88, -0.055, -0.075, 62] }, 11: { time: 1.15, view: [1974, -79, 41, -0.21, 0.065, 52] }, 12: [3680, [0, 0]], 13: { time: 2.6, view: [95, -14, -2, 0.02, -0.12, 58] } };
const software = process.env.SOFTWARE === '1';
const ids = process.argv.slice(2).map(Number).filter((id) => SHOTS[id]);
const out = new URL('../public/maps/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync),
  headless: 'new', protocolTimeout: software ? 900000 : 180000,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=d3d11'])], defaultViewport: { width: 1280, height: 720 },
});
try {
  const page = await browser.newPage();
  if (software) page.setDefaultNavigationTimeout(300000);
  await page.evaluateOnNewDocument(() => localStorage.setItem('soar.v5', JSON.stringify({ settings: { quality: 'ultra' } })));
  await page.goto(`http://localhost:${process.env.PORT || 3105}/?fixed`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: software ? 600000 : 60000 });
  for (const id of ids.length ? ids : Object.keys(SHOTS)) {
    const data = await page.evaluate((id, shot, software) => {
      if (shot.view) { game.state.time = shot.time; game.view(Number(id), ...shot.view, software); } else game.seek(Number(id), shot[0], { look: shot[1] });
      const small = document.createElement('canvas');
      small.width = 640;
      small.height = 360;
      game.pipeline.render(game.state.time);
      const g = small.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(game.renderer.domElement, 0, 0, 640, 360);
      return small.toDataURL('image/webp', 0.82);
    }, id, SHOTS[id], software);
    writeFileSync(new URL(`${id}.webp`, out), Buffer.from(data.split(',')[1], 'base64'));
  }
} finally { await browser.close(); }
