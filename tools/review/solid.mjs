// Is what you see what you hit? Casts the same rays, from round the flown line, at the drawn scene and at the solids.
// npx vite --port 3124 --strictPort   then   node tools/review/solid.mjs 6 [--rays 500] [--port 3124]
import puppeteer from 'puppeteer-core';
const args = process.argv.slice(2), opt = (n, d) => { const i = args.indexOf(`--${n}`); return i > 0 ? Number(args[i + 1]) : d; }, id = Number(args[0]);
const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const b = await puppeteer.launch({ executablePath: chrome, headless: 'new', protocolTimeout: 150000, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'], defaultViewport: { width: 640, height: 360 } });
try {
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => localStorage.setItem('aerohook.v5', JSON.stringify({ settings: { quality: 'medium' } })));
  await p.goto(`http://localhost:${opt('port', 3124)}/?course=${id}&fixed`, { waitUntil: 'load' });
  await p.waitForFunction(() => window.game?.state.run && !document.getElementById('boot'), { timeout: 60000 });
  const out = await p.evaluate((rays) => {
    const { THREE: T, state: { level, view } } = game, V = T.Vector3, id = level.course.id, caster = new T.Raycaster(); let meshes = [], seed = 5, count = 0; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // What is drawn depends on where you are, so look again every 80 m.
    const look = (s) => {
      game.view(id, s, 0, 4); view.root.updateMatrixWorld(true); meshes = [];
      view.root.traverseVisible((o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!o.isMesh || !m || m.transparent || m.depthWrite === false || o.geometry.isInstancedBufferGeometry || !o.geometry.attributes.position) return; m.side = T.DoubleSide; if (o.isInstancedMesh) o.boundingSphere = o.boundingBox = null; const name = [o.name, m.name, m.userData?.kind].filter(Boolean).join('/') || o.parent?.name || o.geometry.type; meshes.push({ o, name }); });
      count = Math.max(count, meshes.length);
    };
    const wall = {}, ghost = {}, from = new V(), dir = new V(), hit = { point: new V(), normal: new V() }; let both = 0, n = 0, chunk = -1, skip = 0; const t0 = performance.now();
    while (n < rays && performance.now() - t0 < 110000) {
      const s = 60 + (n / rays) * (level.track.length - 90); if (Math.floor(s / 80) !== chunk) look((chunk = Math.floor(s / 80)) * 80 + 20); level.flown(s, from).addScaledVector(level.track.right(s, dir), (rnd() - 0.5) * 36); from.y += (rnd() - 0.4) * 22;
      if (from.y < level.deathY + 2 || level.solids.nearest(from, 1.5) < 1.5) { if (++skip > 40) { n++; skip = 0; } continue; }
      const a = rnd() * 6.283, u = (rnd() - 0.5) * 1.5; dir.set(Math.cos(a) * Math.cos(u), Math.sin(u), Math.sin(a) * Math.cos(u)); n++;
      const q = level.solids.raycast(from, dir, 75, hit), solid = q ? hit.distance : 75, sName = q?.item.prefab.name;
      caster.set(from, dir); caster.far = 75; let drawn = 75, dName = null;
      for (const { o, name } of meshes) { const list = caster.intersectObject(o, false); if (list.length && list[0].distance < drawn) { drawn = list[0].distance; dName = name; } }
      const below = (d) => from.y + dir.y * d < level.deathY + 1;
      if (Math.min(solid, drawn) < 74 && Math.abs(solid - drawn) < 2.5) { both++; continue; }
      const bag = solid < drawn - 2.5 && solid < 60 && !below(solid) ? wall : drawn < solid - 2.5 && !below(drawn) ? ghost : null; if (!bag) continue;
      const key = bag === wall ? sName : dName, e = (bag[key] ??= { n: 0, at: [] }); e.n++; if (e.at.length < 5) e.at.push(`${Math.round(s)}(${solid.toFixed(0)}/${drawn.toFixed(0)})`);
    }
    return { n, both, meshes: count, wall, ghost };
  }, opt('rays', 500));
  const show = (o) => Object.entries(o).sort((x, y) => y[1].n - x[1].n).slice(0, 14).map(([k, e]) => `    ${k} x${e.n}: ${e.at.join(' ')}`).join('\n') || '    none';
  console.log(`${id}: ${out.n} rays, ${out.both} hit the same thing. s(solid m/drawn m)\n  solid but not drawn there\n${show(out.wall)}\n  drawn but not solid\n${show(out.ghost)}`);
} finally { await b.close(); }
