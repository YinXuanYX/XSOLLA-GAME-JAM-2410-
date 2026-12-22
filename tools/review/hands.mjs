// A real mouse and real buttons under pointer lock, aimed at chosen points in the world, in the real game.
// node tools/review/hands.mjs pod|ridge [--port 3124] [--shots dir]
import puppeteer from 'puppeteer-core';
const what = process.argv[2], i = process.argv.indexOf('--port'), port = i > 0 ? process.argv[i + 1] : 3124, j = process.argv.indexOf('--shots'), dir = j > 0 ? process.argv[j + 1] : null;
const PLAN = {
  // Hook the dolphins and hold on, like the ring asks you to.
  pod: { course: 7, from: 2215, seconds: 7, until: 2700, aim: `(() => { const o = r.rides[1]; return !o.out && o.s > r.s - 5 && r.clock - (r.rested.get(o.id) ?? -9) > 2 && o.position.distanceTo(p) < 100 ? { at: o.position, button: 'right', hold: 9 } : null; })()` },
  // Straight on under the ridge instead of round it.
  ridge: { course: 6, from: 1290, seconds: 8, until: 1840, aim: `(() => { const lamp = (s) => r.level.lanterns.find((l) => Math.abs(l.s - s) < 3).home;
    if (p.z > -1325) return { at: lamp(1377), button: 'right', hold: 1 };
    if (p.z > -1375) return { at: lamp(1443), button: 'left', hold: 0.35 };
    if (p.z > -1490) return { at: { x: -10, y: 26, z: -1522 }, button: 'right', hold: 1.2 };
    return p.z > -1650 ? { at: { x: -46, y: 30, z: -1690 }, button: 'left', hold: 1 } : null; })()` },
}[what];
const b = await puppeteer.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--window-size=960,540'], defaultViewport: { width: 960, height: 540 } });
try {
  const page = await b.newPage(); page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.evaluateOnNewDocument(() => localStorage.setItem('aerohook.v5', JSON.stringify({ settings: { quality: 'low' } })));
  await page.goto(`http://localhost:${port}/?course=${PLAN.course}&fixed`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
  await page.mouse.move(480, 270); await page.mouse.click(480, 270); await new Promise((r) => setTimeout(r, 400));
  console.log('pointer locked:', await page.evaluate(() => Boolean(document.pointerLockElement)), 'mode', await page.evaluate(() => game.state.mode));
  await page.evaluate((c, s, phase) => {
    game.seek(c, s); if (phase !== null) game.state.run.time += phase;
    game.state.pilot = null; game.state.mode = 'playing'; window.log = []; window.gone = 0;
    const run = game.state.run, drain = run.drain.bind(run); run.drain = () => { const l = drain(); for (const e of l) if (['die', 'tow', 'slingshot', 'gate', 'crash', 'pad'].includes(e.type)) { log.push(`${e.type}${e.cause ? ` ${e.cause}` : ''}@${Math.round(run.s)}`); if (e.type === 'die') gone++; } return l; };
    window.t0 = run.time; game.state.frozen = false;
  }, PLAN.course, PLAN.from, what === 'pod' ? await page.evaluate(() => 0) : null);
  if (what === 'pod') await page.evaluate(() => { const r = game.state.run, o = r.level.rides[1], want = (r.s + 55 - o.from) / o.speed, have = (((r.time + o.phase) % o.every) + o.every) % o.every; r.time += want - have; window.t0 = r.time; });
  let x = 480, y = 270, down = null, since = 0, shot = 0; const end = Date.now() + PLAN.seconds * 1000;
  while (Date.now() < end) {
    const q = await page.evaluate((aim) => { const r = game.state.run, p = r.flight.position, c = game.chase, g = eval(aim); const out = { s: r.s, y: p.y, x: p.x, z: p.z, v: r.flight.speed, t: r.time - t0, gone, held: r.flight.hooks.left.active || r.flight.hooks.right.active }; if (g) { const dx = g.at.x - c.eye.x, dy = g.at.y - c.eye.y, dz = g.at.z - c.eye.z; let yaw = Math.atan2(-dx, -dz) - c.yaw; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw)); Object.assign(out, { yaw, pitch: Math.atan2(dy, Math.hypot(dx, dz)) - c.pitch, button: g.button, hold: g.hold }); } return out; }, PLAN.aim);
    if (q.yaw !== undefined) { const k = 0.55 / 0.0022; x -= q.yaw * k; y -= q.pitch * k; await page.mouse.move(x, y); }
    const near = q.yaw !== undefined && Math.hypot(q.yaw, q.pitch) < 0.09;
    if (!down && near && q.button) { await page.mouse.down({ button: q.button }); down = q.button; since = q.t; } else if (down && (q.t - since > (q.hold ?? 1) || !q.button || (!q.held && q.t - since > 0.3))) { await page.mouse.up({ button: down }); down = null; }
    if (dir && q.t > shot * 1.2) await page.screenshot({ path: `${dir}/hands_${what}${shot++}.jpg`, type: 'jpeg', quality: 70 });
    (globalThis.path ??= []).push(`${q.s.toFixed(0)}/${q.y.toFixed(0)}`);
    if (q.gone || q.s > PLAN.until) { console.log(`${what}: from ${PLAN.from} to ${q.s.toFixed(0)} in ${q.t.toFixed(2)} s, at ${q.x.toFixed(0)},${q.y.toFixed(0)},${q.z.toFixed(0)}, falls ${q.gone}`); break; }
  }
  if (down) await page.mouse.up({ button: down });
  console.log('events', (await page.evaluate(() => log)).join(' ')); console.log('s/height', globalThis.path.filter((_, k) => k % 6 === 0).join(' '));
} finally { await b.close(); }
