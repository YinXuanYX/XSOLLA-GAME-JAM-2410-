// One browser against a race server in this process, through a line that can be bad.
// npx vite --port 3121 --strictPort, then: node tests/break/rig.mjs <scenario>
import puppeteer from 'puppeteer-core';
import { createServer } from 'node:http';
import net from 'node:net';
import { attachRace } from '../../server/attach.js';
import { PHASES } from '../../src/net/protocol.js';

// The race server listens here and the bad line in front of it one above, so two rigs need ports apart.
export const PORT = Number(process.env.RIG_PORT ?? 8821);

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SITE = 'http://localhost:3121/';

export async function rig({ phases = {}, delay = 0, jitter = 0 } = {}) {
  const http = createServer(), line = { delay, jitter, dead: false, sockets: new Set() };
  const server = attachRace(http, { log: (l) => console.log('  server:', l), phases: { ...PHASES, ...phases } });
  await new Promise((r) => http.listen(PORT, '127.0.0.1', r));
  await server.hub.levels.warm();
  const proxy = net.createServer((a) => {
    const b = net.connect(PORT, '127.0.0.1');
    for (const [from, to] of [[a, b], [b, a]]) {
      let at = 0;
      from.on('data', (d) => { at = Math.max(at, Date.now() + line.delay + Math.random() * line.jitter); setTimeout(() => !line.dead && !to.destroyed && to.write(d), Math.max(0, at - Date.now())); });
      from.on('close', () => to.destroy()); from.on('error', () => to.destroy());
    }
    line.sockets.add(a);
  });
  await new Promise((r) => proxy.listen(PORT + 1, '127.0.0.1', r));
  const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new',
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--window-size=640,360'] });
  const errors = [];
  const open = async ({ auto = '0.95', query = '', url = `ws://127.0.0.1:${PORT + 1}/race` } = {}) => {
    const page = (await browser.pages())[0];
    await page.setViewport({ width: 640, height: 360 });
    page.on('pageerror', (e) => errors.push((e.stack || e.message).slice(0, 300)));
    await page.evaluateOnNewDocument(() => localStorage.getItem('aerohook.v5') ?? localStorage.setItem('aerohook.v5', JSON.stringify({ settings: { quality: 'ultraLow' } })));
    await page.goto(`${SITE}?fixed&server=${encodeURIComponent(url)}${auto ? `&auto=${auto}` : ''}${query}`);
    await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
    return page;
  };
  const until = async (page, test, ms = 60000, ...args) => (await page.waitForFunction(test, { timeout: ms, polling: 50 }, ...args)).jsonValue();
  const start = async (page, map = 5, bots = 'easy') => {
    await page.evaluate(() => { game.race.enter(); game.race.act('create'); });
    await until(page, () => game.race.room?.phase === 'lobby');
    await page.evaluate((m, b) => { game.race.act('option', { bots: b }); game.race.act('vote', { map: m }); game.race.act('start'); }, map, bots);
  };
  const close = async () => { await browser.close(); server.close(); proxy.close(); http.close(); for (const s of line.sockets) s.destroy(); if (errors.length) console.log('  page errors:', [...new Set(errors)]); setTimeout(() => process.exit(0), 300); };
  return { server, hub: server.hub, line, browser, open, until, start, close, errors };
}
