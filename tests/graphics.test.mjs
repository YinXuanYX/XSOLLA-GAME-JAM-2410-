import test from 'node:test';
import assert from 'node:assert/strict';
import { Save } from '../src/game/save.js';
import { changeSetting, choices, resolveQuality, TIERS } from '../src/render/quality.js';
import { AutoQuality, startingPreset } from '../src/render/auto.js';

test('preset resolution covers scale, pixel ratio, MSAA, shadows and effects', () => {
  const rows = TIERS.map((quality) => {
    const q = resolveQuality({ quality });
    return [q.scale, q.pixelRatio, q.samples, q.shadow, !!q.ao, !!q.shafts];
  });
  assert.deepEqual(rows, [
    [1, 2, 4, 4096, true, true], [1, 1.5, 4, 3072, true, true],
    [0.85, 1, 0, 2048, false, true], [0.65, 1, 0, 0, false, false], [1, 1, 0, 0, false, false],
  ]);
  assert.deepEqual(TIERS.map((quality) => resolveQuality({ quality }).light), [false, false, false, true, true]);
  assert.equal(resolveQuality({ quality: 'ultraLow' }).maxHeight, 480);
  for (const quality of TIERS) assert.ok(resolveQuality({ quality }).endless >= 350, `${quality} hides solids too close`);
  assert.deepEqual(resolveQuality({ quality: 'auto', autoPreset: 'medium' }), resolveQuality({ quality: 'medium' }));
});

test('overrides switch to Custom, preserve other choices and survive a preset round trip', () => {
  const base = { quality: 'auto', autoPreset: 'ultra' };
  let settings = changeSetting(base, 'shadows', 'low');
  assert.equal(settings.quality, 'custom');
  settings = changeSetting(settings, 'blur', 'low');
  const custom = resolveQuality(settings);
  assert.equal(custom.shadow, 0);
  assert.equal(custom.light, false);
  assert.equal(custom.blur, 0);
  assert.equal(custom.steps, resolveQuality(base).steps);
  settings = changeSetting(settings, 'quality', 'medium');
  assert.equal(choices(settings).shadows, 'medium');
  assert.deepEqual(resolveQuality(changeSetting(settings, 'quality', 'custom')), custom);
  assert.equal(changeSetting(base, 'fps', true).quality, 'auto');
});

test('v5 saves retain records and settings, and default to a hidden FPS counter', (t) => {
  const old = { settings: { quality: 'low', fov: 81 }, records: { 1: { best: 19, ghost: [1, 2, 3] } } };
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => previous ? Object.defineProperty(globalThis, 'localStorage', previous) : delete globalThis.localStorage);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key) => key === 'aerohook.v5' ? JSON.stringify(old) : null,
  } });
  const save = new Save();
  assert.deepEqual(save.records, old.records);
  assert.equal(save.settings.fov, 81);
  assert.equal(save.settings.fps, false);
  assert.equal(save.settings.frameLimit, 'off');
  assert.equal(resolveQuality(save.settings).light, true);
});

test('Auto respects hardware, measured headroom and remembered choices', () => {
  for (const gpu of ['Intel Iris Xe', 'Intel(R) UHD Graphics 620', 'AMD Radeon(TM) Graphics', 'Radeon 780M']) {
    assert.equal(startingPreset(gpu, 3), 'low');
    assert.equal(startingPreset(gpu, 80), 'ultraLow');
    assert.equal(startingPreset(gpu, 3, 'medium'), 'medium', 'a remembered preset wins');
  }
  assert.equal(startingPreset('SwiftShader', 3), 'ultraLow');
  assert.equal(startingPreset('Apple M3', 9), 'high');
  assert.equal(startingPreset('Apple M1', 20), 'medium');
  assert.equal(startingPreset('NVIDIA GeForce RTX 4080', 6), 'ultra');
  assert.equal(startingPreset('NVIDIA GeForce RTX 4060', 120), 'high');
  assert.equal(startingPreset('NVIDIA GeForce RTX 4080', 6, 'medium'), 'medium');
});

function feed(auto, ms, frames) {
  const changes = [];
  for (let i = 0; i < frames; i++) {
    const change = auto.sample(ms);
    if (change) changes.push(change);
  }
  return changes;
}

test('Auto accepts steady 60, ignores hitches, probes resolution then steps down without flapping', () => {
  const auto = new AutoQuality('high', 165);
  assert.deepEqual(feed(auto, 16.7, 600), []);
  assert.deepEqual(feed(auto, 67, 35), []);
  assert.deepEqual(feed(auto, 16.7, 250), []);
  assert.deepEqual(feed(auto, 28, 300), [{ scale: 0.84 }, { tier: 'medium', scale: 1 }]);
  assert.deepEqual(feed(auto, 7, 3000), []);
});

test('Auto keeps a useful GPU reduction and can raise a tier at most once per session', () => {
  const auto = new AutoQuality('high', 120);
  assert.deepEqual(feed(auto, 28, 204), [{ scale: 0.84 }]);
  assert.deepEqual(feed(auto, 16, 84), [{ tier: 'high', scale: 0.84 }]);
  const fast = new AutoQuality('medium', 120);
  assert.deepEqual(feed(fast, 8, 3600), [{ tier: 'high', scale: 1 }]);
});

test('an unplayable machine drops a preset within seconds and stops at Ultra Low', () => {
  const auto = new AutoQuality('high', 60), seen = [];
  let ms = 0, first = 0;
  while (ms < 60000) {
    ms += 70;
    const change = auto.sample(70);
    if (change?.tier && change.tier !== seen.at(-1)) { seen.push(change.tier); first ||= ms; }
  }
  assert.deepEqual(seen, ['medium', 'low', 'ultraLow']);
  assert.ok(first < 7000, `first step took ${first} ms`);
});

test('a chosen 30 fps limit is not mistaken for lag', () => {
  assert.deepEqual(feedLimited(new AutoQuality('high', 60), 33.4, 2000), []);
  assert.equal(feedLimited(new AutoQuality('high', 60), 90, 200)[0].tier, 'medium');
});

function feedLimited(auto, ms, frames) {
  return Array.from({ length: frames }, () => auto.sample(ms, 1000 / 30)).filter(Boolean);
}
