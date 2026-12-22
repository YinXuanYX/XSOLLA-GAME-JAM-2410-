// NO_HMR=1 npx vite --port 3105 --strictPort
// node tools/perf.mjs [output directory] [baseline | ultra high medium low ultraLow]
// --quick samples four GPU checkpoints. --compare also runs 6x CPU flights.
// Set REFERENCE_URL and ROUNDS for alternating runs, SOFTWARE=1 for SwiftShader.
import puppeteer from 'puppeteer-core';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , dir = 'perf', ...presets] = process.argv;
mkdirSync(dir, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
  ].find(existsSync),
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', process.env.SOFTWARE ? '--use-angle=swiftshader' : '--use-angle=d3d11', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1920,1080'],
  defaultViewport: { width: 1920, height: 1080 },
});
const url = process.env.PERF_URL || 'http://localhost:3105/';
const baseline = join(dir, 'baseline.json');
// The bundled baseline is High on 8d20aba at 1920×1080. Prefer a local reference run.
const reference = existsSync(baseline) ? baseline : new URL('./perf-baseline.json', import.meta.url);
try {
  if (presets.includes('--quick') || presets.includes('--compare')) {
    const urls = (process.env.TIERS || 'low ultraLow').split(' ').map(tier => [tier, url]);
    if (process.env.REFERENCE_URL) urls.unshift(['before', process.env.REFERENCE_URL]);
    await compareLow(browser, dir, urls, Number(process.env.ROUNDS || 1), presets.includes('--compare'));
  } else await benchmark();
} finally {
  await browser.close();
}

async function benchmark() {
  const rows = presets.includes('baseline') ? [] : JSON.parse(readFileSync(reference));
  for (const preset of presets.length ? presets : ['ultra', 'high', 'medium', 'low', 'ultraLow']) {
    const page = await browser.newPage();
    page.on('pageerror', fail);
    page.on('console', (m) => { if (m.type() === 'error') fail(m.text()); });
    await page.evaluateOnNewDocument((quality) => {
      let seed = 5;
      Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
      localStorage.setItem('aerohook.v5', JSON.stringify({ settings: { quality } }));
    }, preset === 'baseline' ? 'high' : preset);
    await page.goto(url + '?fixed&auto=1&course=1');
    await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 90000 });
    await page.evaluate(() => {
      const { state, avatar, camera, pipeline, atmosphere, THREE } = game;
      state.frozen = true;
      game.chase.trauma = game.chase.kick = 0;
      avatar.time = 0;
      game.restart();
      state.time = 0;
      const p = state.run.flight.position;
      camera.position.copy(p).add(new THREE.Vector3(1.6, 0.55, -2.25));
      camera.lookAt(p);
      camera.fov = 44;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      document.querySelector('.ah-ui').style.display = 'none';
      for (let i = 0; i < 32; i++) {
        const { flight } = state.run;
        avatar.update(1 / 60, { position: p, velocity: flight.velocity, yaw: state.level.spawnYaw, pitch: 0, hooks: flight.hooks, grounded: true, flow: 0, burst: 0 });
        state.view.update(1 / 60, 0, state.run, camera, pipeline);
        atmosphere.update(1 / 60, 0, camera, p);
        pipeline.rush = 0;
        pipeline.render(0);
      }
    });
    await page.screenshot({ path: join(dir, preset + '-hero.png') });
    await page.evaluate(() => { document.querySelector('.ah-ui').style.display = ''; game.camera.fov = 68; });
    const results = [];
    for (const [id, distance] of [[1, 330], [2, 900], [3, 1100], [4, 1600]]) {
      const stats = await page.evaluate(measure, id, distance, Boolean(process.env.DRAWS));
      Object.assign(stats, await page.evaluate(gpuTimes, 15));
      if (stats.draws) console.table(stats.draws);
      delete stats.draws;
      const row = { preset, id, distance, ...stats };
      results.push(row);
      rows.push(row);
      console.log(JSON.stringify(row));
      if (id < 4) await page.screenshot({ path: join(dir, `${preset}-${id}.png`) });
    }
    writeFileSync(join(dir, preset + '.json'), JSON.stringify(results, null, 2));
    await page.close();
  }
  console.table(rows);
  writeFileSync(join(dir, 'results.json'), JSON.stringify(rows, null, 2));
}

function fail(error) {
  console.error(error);
  process.exitCode = 1;
}

function measure(id, distance, detail) {
  const { renderer, pipeline, avatar, state, seek } = window.game;
  state.time = 0;
  state.clock.reset();
  state.thunder = 100;
  seek(id, distance);
  const gl = renderer.getContext(), px = new Uint8Array(4);
  const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  // Count projectObject/renderObject visits, including roots rejected by visible=false.
  function visits(o) {
    let count = 1;
    if (o.visible) for (const child of o.children) count += visits(child);
    return count;
  }
  let calls = 0, triangles = 0, walked = 0, count, pass, draws, current;
  const render = renderer.render, draw = renderer.renderBufferDirect;
  renderer.render = function (root, ...args) {
    pass++;
    count += visits(root) * (this.shadowMap.needsUpdate ? 2 : 1);
    return render.call(this, root, ...args);
  };
  if (detail) renderer.renderBufferDirect = function (camera, scene, geometry, mat, obj, ...args) {
    const key = [pass, mat.type, mat.id, obj.name, obj.parent?.name].join('/');
    const before = this.info.render.triangles;
    draw.call(this, camera, scene, geometry, mat, obj, ...args);
    const entry = current[key] ??= { calls: 0, triangles: 0 };
    entry.calls++;
    entry.triangles += this.info.render.triangles - before;
  };
  for (let i = 0; i < 6; i++) {
    count = pass = 0;
    current = {};
    pipeline.render(state.time);
    if (renderer.info.render.calls > calls) {
      calls = renderer.info.render.calls;
      draws = current;
    }
    triangles = Math.max(triangles, renderer.info.render.triangles);
    walked = Math.max(walked, count);
  }
  renderer.render = render;
  renderer.renderBufferDirect = draw;
  const times = [];
  for (let i = 0; i < 24; i++) {
    sync();
    const t = performance.now();
    state.view.update(0, state.time, state.run, game.camera, pipeline);
    pipeline.render(state.time);
    times.push(performance.now() - t);
  }
  const cpuMs = times.sort((a, b) => a - b)[12];
  const { flight } = state.run;
  const t = performance.now();
  for (let i = 0; i < 100; i++) avatar.update(1 / 60, {
    position: flight.position, velocity: flight.velocity, yaw: 0, pitch: 0, hooks: flight.hooks, grounded: false, flow: 0, burst: 0,
  });
  const avatarMs = +((performance.now() - t) / 100).toFixed(3);
  return { calls, triangles, walked, cpuMs: +cpuMs.toFixed(2), avatarMs, draws: detail ? draws : null };
}

async function gpuTimes(samples) {
  const { renderer, pipeline, state, scene } = game;
  const gl = renderer.getContext();
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  if (!ext) return { gpuMs: null, passes: null };
  const names = new Map([[scene, 'scene'], [pipeline.fx, 'fx']]);
  for (const [key, pass] of Object.entries(pipeline)) {
    if (pass?.material?.isShaderMaterial) names.set(pass.material, ['down', 'up', 'prefilter'].includes(key) ? 'bloom' : key);
  }
  const clouds = pipeline.clouds;
  if (clouds) {
    names.set(clouds.march.material, 'clouds');
    names.set(clouds.resolve.material, 'resolve');
  }
  const queries = [], render = renderer.render;
  function timed(frame, key, fn) {
    const q = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
    fn();
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    queries.push({ q, frame, key });
  }
  const frames = Array.from({ length: samples }, () => ({}));
  gl.getParameter(ext.GPU_DISJOINT_EXT);
  for (const frame of frames) {
    timed(frame, 'total', () => pipeline.render(state.time));
  }
  try {
    for (const frame of frames) {
      renderer.render = function (root, camera) {
        const key = names.get(root) || names.get(root.material) || 'other';
        timed(frame, key, () => render.call(this, root, camera));
      };
      pipeline.render(state.time);
    }
    gl.flush();
    const deadline = performance.now() + 15000;
    while (!gl.getQueryParameter(queries.at(-1).q, gl.QUERY_RESULT_AVAILABLE)) {
      if (performance.now() > deadline) throw new Error('GPU timer timed out');
      await new Promise(requestAnimationFrame);
    }
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) return { gpuMs: null, passes: null };
    for (const { q, key, frame } of queries) frame[key] = (frame[key] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
    const passes = {};
    for (const key of new Set(frames.flatMap(Object.keys))) {
      const values = frames.map(f => f[key] || 0).sort((a, b) => a - b);
      passes[key] = +values[Math.floor(samples / 2)].toFixed(3);
    }
    const { total, ...rest } = passes;
    return { gpuMs: total, passes: rest };
  } finally {
    renderer.render = render;
    for (const { q } of queries) gl.deleteQuery(q);
  }
}

async function throttledFlight(page, course) {
  await page.setViewport({ width: 1366, height: 768 });
  const session = await page.createCDPSession();
  await page.evaluate(id => { game.seek(id, 80); game.state.frozen = false; }, course);
  await page.waitForFunction(() => game.audio.effects && game.state.run.s > 100);
  try {
    await session.send('Emulation.setCPUThrottlingRate', { rate: process.env.SOFTWARE ? 1 : 6 });
    return await page.evaluate(async () => {
      const next = () => new Promise(requestAnimationFrame);
      const settle = await next();
      while ((await next()) - settle < 1200) {}
      const start = await next(), times = [];
      let now = start, count = 0;
      const from = game.state.run.s;
      while (now - start < 6000) {
        const stamp = await next();
        times.push(stamp-now);
        now = stamp;
        count++;
      }
      game.state.frozen = true;
      times.sort((a,b) => a-b);
      return { p95: +times[Math.floor(times.length * 0.95)].toFixed(2), fps: +(count * 1000 / (now - start)).toFixed(1), from, to: game.state.run.s };
    });
  } finally {
    await session.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await session.detach();
  }
}

async function compareLow(browser, dir, urls, rounds, cpu) {
  const results = [];
  for (let i = 0; i < rounds; i++) {
    for (const [build, url] of urls) {
      const page = await browser.newPage();
      page.on('pageerror', fail);
      page.on('console', m => { if (m.type() === 'error') fail(m.text()); });
      const quality = build === 'before' ? 'low' : build;
      if (process.env.SMALL) await page.setViewport({ width: 1366, height: 768 });
      await page.evaluateOnNewDocument(quality => localStorage.setItem('aerohook.v5', JSON.stringify({ settings: { quality } })), quality);
      await page.goto(url + '?fixed&auto=1&course=1');
      await page.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 90000 });
      const row = { build, points: [] };
      if (!process.env.CPU_ONLY) for (const [id, s] of [[1, 330], [2, 900], [3, 480], [4, 520]]) {
        const stats = await page.evaluate((id, s) => {
          game.state.time = 0;
          game.state.clock.reset();
          game.state.thunder = 100;
          const counts = game.seek(id, s);
          return { ...counts, size: [game.pipeline.w, game.pipeline.h], ...game.renderer.info.memory };
        }, id, s);
        let gpu = await page.evaluate(gpuTimes, 15);
        if (!gpu.gpuMs) gpu = await page.evaluate(gpuTimes, 15);
        row.points.push({ id, ...stats, ...gpu });
        console.log(build, id, JSON.stringify(row.points.at(-1)));
        if (!i) await page.screenshot({ path: join(dir, build + '-' + id + '.png') });
      }
      if (cpu && !i) {
        row.throttled = [];
        for (const id of quality === 'ultraLow' ? [1,2,3,4] : [1]) {
          const flight = await throttledFlight(page, id);
          row.throttled.push(flight);
          console.log(build, id, flight);
        }
      }
      await page.close();
      results.push(row);
      writeFileSync(join(dir, 'comparison.json'), JSON.stringify(results, null, 2));
    }
  }
}
