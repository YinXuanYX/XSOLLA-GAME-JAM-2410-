import test from 'node:test';
import assert from 'node:assert/strict';
import { Save } from '../src/game/save.js';
import { changeSetting, choices, renderSize, resolveQuality, TIERS } from '../src/render/quality.js';
import { AutoQuality, startingPreset } from '../src/render/auto.js';
import { Avatar } from '../src/actors/Avatar.js';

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
    getItem: (key) => key === 'soar.v5' ? JSON.stringify(old) : null,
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
  assert.equal(startingPreset('Apple GPU', 6), 'high');
  assert.equal(startingPreset('Apple GPU', 6, null, true), 'medium', 'a phone or tablet starts at medium at most');
  assert.equal(startingPreset('Apple GPU', 40, null, true), 'low');
  for (const gpu of ['Adreno (TM) 812', 'Mali-G715']) assert.equal(startingPreset(gpu, 6, null, true), 'low');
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
  assert.deepEqual(feed(fast, 8, 3600), [{ tier: 'high', scale: 1, later: true }], 'a raise waits for the next map');
  assert.deepEqual(feed(new AutoQuality('low', 120, 1, true), 8, 3600), [], 'a phone is raised to what it cannot draw');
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

// Captured at f3aecd8, before phones got their own sizes. Three sizes per preset: dynamic scale 1, 0.84 and 0.72.
const DESKTOP = {
  '1280x720': {
    ultra: '1280x720 1075x605 922x518',
    high: '1280x720 1075x605 922x518',
    medium: '1088x612 914x514 783x441',
    low: '832x468 832x468 832x468',
    ultraLow: '853x480 717x403 640x360',
  },
  '1366x768': {
    ultra: '1366x768 1147x645 984x553',
    high: '1366x768 1147x645 984x553',
    medium: '1161x653 975x548 836x470',
    low: '888x499 854x480 854x480',
    ultraLow: '854x480 717x403 640x360',
  },
  '1920x1080': {
    ultra: '1920x1080 1613x907 1382x778',
    high: '1920x1080 1613x907 1382x778',
    medium: '1632x918 1371x771 1175x661',
    low: '1248x702 1048x590 899x505',
    ultraLow: '853x480 717x403 640x360',
  },
  '2560x1440': {
    ultra: '2560x1440 2150x1210 1843x1037',
    high: '2560x1440 2150x1210 1843x1037',
    medium: '2176x1224 1828x1028 1567x881',
    low: '1248x702 1048x590 899x505',
    ultraLow: '853x480 717x403 640x360',
  },
};

test('desktop windows at pixel ratio 1 keep the sizes they had before phone support', () => {
  for (const [window, presets] of Object.entries(DESKTOP)) for (const [quality, sizes] of Object.entries(presets)) {
    const [width, height] = window.split('x').map(Number), q = resolveQuality({ quality });
    const now = [1, 0.84, 0.72].map((dynamic) => renderSize(q, width, height, 1, dynamic));
    assert.equal(now.map(({ w, h }) => `${w}x${h}`).join(' '), sizes, `${quality} at ${window}`);
    for (const { h, pixelRatio } of now) assert.ok(Math.abs(pixelRatio - (q.light ? h / height : 1)) < 0.002);
  }
});

test('a dense phone screen gets enough lines, the right shape and room for the dynamic scale', () => {
  for (const [width, height, dpr] of [[394, 730, 3.25], [780, 360, 3.25], [360, 616, 2], [844, 390, 3]]) {
    const lines = TIERS.map((quality) => {
      const q = resolveQuality({ quality }), full = renderSize(q, width, height, dpr), less = renderSize(q, width, height, dpr, 0.72);
      for (const { w, h, pixelRatio } of [full, less]) {
        assert.ok(Math.abs(w / h - width / height) < 0.01, `${quality} squashes ${width}x${height} to ${w}x${h}`);
        assert.ok(pixelRatio * width >= w - 1, `${quality} shows fewer pixels than it draws`);
      }
      assert.ok(full.w <= width * dpr + 1);
      assert.ok(Math.abs(less.w / full.w - 0.72) < 0.01, `${quality} ignores the dynamic scale`);
      return Math.min(full.w, full.h);
    });
    assert.deepEqual(lines, [Math.min(1080, Math.min(width, height) * dpr), Math.min(760, Math.min(width, height) * dpr), 640, 540, 400]);
  }
});

test('the hero wears red and blue until a race gives them a colour, and gets it back after', () => {
  const avatar = new Avatar(), strength = () => [avatar.bodyMaterial, avatar.clothMaterial].map((m) => m.userData.uniforms.uTeam.value.w);
  assert.deepEqual(strength(), [0, 0]);
  avatar.setTeam(0xff8800);
  assert.deepEqual(strength(), [1, 1]);
  avatar.setTeam(null);
  assert.deepEqual(strength(), [0, 0]);
});
