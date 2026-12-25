import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { Worker as Thread, isMainThread, parentPort } from 'node:worker_threads';

// What Vite does with the address of the worker, and with JSON.
registerHooks({
  resolve: (name, context, next) => (name === 'virtual:map-worker' ? { url: `data:text/javascript,export default ${JSON.stringify(import.meta.url)}`, shortCircuit: true } : next(name, context)),
  load: (url, context, next) => (url.endsWith('.json') ? { format: 'json', source: readFileSync(new URL(url)), shortCircuit: true } : next(url, context)),
});

if (!isMainThread) {
  // The worker as a browser would run it. What it says of broken shapes goes to the page as an error.
  const waiting = [];
  Object.assign(globalThis, { self: globalThis, postMessage: (data, list) => parentPort.postMessage(data, list), close: () => setTimeout(() => process.exit(), 30) });
  parentPort.on('message', (data) => (self.onmessage ? self.onmessage({ data }) : waiting.push(data)));
  console.error = (...said) => { throw new Error(said[0]); };
  await import('../src/world/maker.js');
  for (const data of waiting) self.onmessage({ data });
} else {
  const threads = [], came = [];   // `came`: the names in every message of a worker
  globalThis.Worker = class {
    constructor(url) { this.thread = new Thread(new URL(url)); threads.push(this); this.thread.on('message', (data) => { came.push([data.shared ? 'shared' : 'map', (data.shared ?? data).map(([name]) => name)]); this.onmessage?.({ data }); }).on('error', (e) => this.onerror?.(e)).on('exit', () => { this.gone = true; }); }
    postMessage(data, list) { this.thread.postMessage(data, list); }
    terminate() { this.gone = true; this.thread.terminate(); }
  };
  const { ahead, shared } = await import('../src/world/ahead.js'), { made, names } = await import('../src/core/made.js'), { resolveQuality } = await import('../src/render/quality.js');
  const failed = [];
  console.warn = (...said) => failed.push(said.join(' '));

  test('maps are made one after the other, some twice, and nothing arrives empty', async () => {
    const quality = resolveQuality({ quality: 'low' });
    // As the page starts: it waits for the first two things that all maps share, and wants a map before it has the others.
    await shared(['detail', 'slopes']);
    // The first time as the menu shows them, then as a chase does.
    for (const [id, chase] of [[10, false], [10, true], [1, true], [3, true], [9, true], [9, false], [1, false]]) {
      await ahead(id, quality, chase);
      assert.deepEqual(failed, [], `map ${id}${chase ? ' in a chase' : ''}`);
    }
    for (const name of names()) {
      const thing = made(name, () => assert.fail('it was handed over'));
      for (const g of [thing, thing?.geometry, ...Object.values(thing ?? {})]) if (g?.isBufferGeometry) assert.ok(g.attributes.position.array.length > 0, name);
    }
    // What they share came once and by itself. A map that takes it along leaves nothing for the next worker, which then makes it again.
    const all = (what) => came.filter(([kind]) => kind === what).flatMap(([, list]) => list), common = ['detail', 'slopes', 'clouds', 'plants', 'leaves', 'needles'];
    assert.deepEqual(all('shared'), common);
    assert.deepEqual(all('map').filter((name) => common.includes(name)), []);
    // Every worker makes one map and then ends. Only the next one is still there.
    assert.equal(threads.length, 8);
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(threads.filter((t) => !t.gone).length, 1);
  });

  test('when a worker fails, the page hears of it at once', async () => {
    const start = performance.now();
    failed.length = 0;
    await ahead(99, resolveQuality({ quality: 'low' }), true);
    assert.equal(failed.length, 1);
    assert.ok(performance.now() - start < 8000);
    for (const t of threads) t.terminate();
  });
}
