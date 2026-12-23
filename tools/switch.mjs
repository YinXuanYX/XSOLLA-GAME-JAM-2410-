// What a player sees while the game changes maps: how long the cover is up, how long the page stands still and how many
// frames of the two wipes reach the screen. Serve a build, then:
// node tools/switch.mjs [ids, default 1 5 8 9] [--url http://localhost:3105/] [--cpu 4] [--quality low] [--rounds 1] [--gpu low] [--profile file.cpuprofile]
import puppeteer from 'puppeteer-core';
import { existsSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args.splice(i, 2)[1]; };
const url = opt('url', 'http://localhost:3105/'), cpu = Number(opt('cpu', 4)), quality = opt('quality', 'low'), rounds = Number(opt('rounds', 1)), gpu = opt('gpu', 'low'), profile = opt('profile', null);
const ids = args.length ? args.map(Number) : [1, 5, 8, 9];
const chrome = process.env.CHROME_PATH || ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function change(id) {
  const browser = await puppeteer.launch({
    executablePath: chrome, headless: 'new', defaultViewport: { width: 1280, height: 720 },
    args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--mute-audio', '--window-size=1280,720', ...(gpu === 'low' ? ['--force_low_power_gpu'] : [])],
  });
  try {
    const page = await browser.newPage(), cdp = await page.createCDPSession(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => /made on the page/.test(m.text()) && errors.push(m.text()));
    await page.evaluateOnNewDocument((q) => { for (const key of ['soar.v5', 'aerohook.v5']) localStorage.setItem(key, JSON.stringify({ settings: { quality: q } })); }, quality);
    // From a map that is not measured, so each one is built for the first time, as it is for someone who just opened the game.
    await page.goto(`${url}${url.includes('?') ? '&' : '?'}fixed`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 90000 });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    // The worker that makes the maps is as slow as the page, or the numbers flatter it.
    let slowed = null;
    page.on('workercreated', (worker) => { slowed = worker.client.send('Emulation.setCPUThrottlingRate', { rate: cpu }).then(() => true, () => false); });
    await wait(1500);
    if (profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    await browser.target().createCDPSession().then((s) => (change.trace = s));
    const events = [], trace = change.trace;
    trace.on('Tracing.dataCollected', ({ value }) => events.push(...value));
    if (!profile) await trace.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['viz', 'blink.user_timing'], excludedCategories: ['*'] } });
    const seen = await page.evaluate(async (map) => {
      const { ui, state, play } = game, veil = ui.veil.bind(ui), out = { tasks: [], gpu: game.renderer.getContext().getParameter(game.renderer.getContext().getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) };
      new PerformanceObserver((list) => { for (const e of list.getEntries()) out.tasks.push([e.startTime, e.duration]); }).observe({ type: 'longtask' });
      const cleared = new Promise((done) => {
        ui.veil = (on) => {
          if (on === ui.covering) return veil(on);
          ui.covering = on;
          performance.mark(on ? 'in' : 'out'); out[on ? 'in' : 'out'] = performance.now();
          return veil(on).then(() => { performance.mark(on ? 'covered' : 'clear'); out[on ? 'covered' : 'clear'] = performance.now(); if (!on) done(); });
        };
      });
      const stamps = []; let on = true; const tick = (t) => { stamps.push(t); if (on) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      await play(map); out.playing = performance.now();
      if (ui.covering) await cleared; else out.clear = performance.now();
      const end = performance.now(); await new Promise((r) => setTimeout(r, 1000)); on = false;
      out.start = stamps.slice(1).map((t, i) => t - stamps[i]).filter((_, i) => stamps[i] > end).sort((a, b) => b - a)[0];
      out.map = state.level.course.id;
      return out;
    }, id);
    if (profile) { writeFileSync(profile, JSON.stringify((await cdp.send('Profiler.stop')).profile)); return { id, gpu: seen.gpu }; }
    const ended = new Promise((r) => trace.once('Tracing.tracingComplete', r)); await trace.send('Tracing.end'); await ended;
    const mark = (name) => events.find((e) => e.name === name && e.cat.includes('user_timing'))?.ts, drawn = events.filter((e) => e.name === 'Display::DrawAndSwap' && e.ph !== 'E').map((e) => e.ts).sort((a, b) => a - b);
    // The longest time the screen showed the same picture between two marks.
    const still = (from, to) => { const list = [mark(from), ...drawn.filter((t) => t > mark(from) && t < mark(to)), mark(to)]; return Math.max(...list.slice(1).map((t, i) => t - list[i])) / 1000; };
    const during = (from, to) => drawn.filter((t) => t > mark(from) && t < mark(to)).length / ((mark(to) - mark(from)) / 1e6);
    if (slowed && !(await slowed)) console.log('note: Chrome did not slow the worker down');
    if (seen.map !== id || errors.length) throw new Error(`map ${seen.map}, ${errors.join(' | ')}`);
    return {
      id, gpu: seen.gpu, cover: seen.clear - seen.in, wipeInFps: during('in', 'covered'), wipeInStill: still('in', 'covered'), hold: seen.out - seen.covered,
      holdStill: still('covered', 'out'), longest: Math.max(0, ...seen.tasks.filter(([t]) => t >= seen.in && t < seen.clear).map(([, d]) => d)),
      wipeOutFps: during('out', 'clear'), wipeOutStill: still('out', 'clear'), firstSecondWorst: seen.start,
    };
  } finally { await browser.close(); }
}

const rows = [];
for (let i = 0; i < rounds; i++) for (const id of ids) rows.push(await change(id));
if (profile) { console.log(rows[0].gpu, 'profile in', profile); process.exit(0); }
console.log(`${rows[0].gpu}\nCPU ${cpu}x slower, ${quality}, median of ${rounds}. ms unless it says fps`);
const median = (list) => [...list].sort((a, b) => a - b)[list.length >> 1], keys = Object.keys(rows[0]).slice(2);
console.table(ids.map((id) => ({ map: id, ...Object.fromEntries(keys.map((k) => [k, Math.round(median(rows.filter((r) => r.id === id).map((r) => r[k])))])) })));
