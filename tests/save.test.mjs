import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { DEFAULT_SETTINGS, Ghost, Recorder, SHARED_SETTINGS, Save, cleanSettings, medalFor, nextMedal } from '../src/game/save.js';

const timed = { endless: false, medals: { author: 30, gold: 36, silver: 46, bronze: 70 } };
const endless = { endless: true, medals: { author: 9000, gold: 6000, silver: 3500, bronze: 1500 } };

test('medals reward low times on courses and long distances in endless', () => {
  assert.deepEqual([29, 36, 40, 60, 90].map((t) => medalFor(timed, t)), ['author', 'gold', 'silver', 'bronze', 'none']);
  assert.deepEqual([9500, 6000, 4000, 1500, 200].map((d) => medalFor(endless, d)), ['author', 'gold', 'silver', 'bronze', 'none']);
});

test('the next medal is always one step up', () => {
  assert.deepEqual(nextMedal(timed, 40), { name: 'gold', time: 36 });
  assert.deepEqual(nextMedal(timed, 90), { name: 'bronze', time: 70 });
  assert.equal(nextMedal(timed, 20), null);
});

const storage = (kept = {}) => ({ kept, getItem: (key) => kept[key] ?? null, setItem: (key, value) => { kept[key] = value; } });
const holding = (save) => storage({ 'soar.v5': JSON.stringify(save) });

test('a save from the old address moves in, and the better record stays', () => {
  const courses = [{ id: 1 }, { id: 2, slot: '2b' }, { id: 3 }, { id: 4, endless: true }], record = (best) => ({ best });
  const old = { settings: { fov: 81 }, records: { 1: record(33), '2b': record(50), 4: record(900) } };
  const fresh = new Save(storage());
  fresh.adopt(old, courses);
  assert.equal(fresh.settings.fov, 81);
  assert.deepEqual(fresh.records, old.records);
  const played = new Save(holding({ settings: { sfx: 0.3 }, records: { 1: record(30), '2b': record(60), 3: record(70), 4: record(1200) } }));
  played.adopt(old, courses);
  assert.equal(played.settings.fov, 68, 'settings changed at the new address are kept');
  assert.deepEqual(played.records, { 1: record(30), '2b': record(50), 3: record(70), 4: record(1200) });
});

test('a save from before accounts opens as it was and stays readable', () => {
  const old = { settings: { ...DEFAULT_SETTINGS, quality: 'low', fov: 81, autoGPU: 'RTX', graphics: { blur: 'low' } }, records: { 1: { best: 19, medal: 'gold', splits: [4], ghost: [1, 2, 3] }, 2: { best: 30 } } };
  const kept = holding(old), save = new Save(kept);
  assert.deepEqual([save.settings, save.records], [old.settings, old.records]);
  save.change({ fov: 90 });
  save.submit({ id: 3, ...timed }, 44, [], [1, 2, 3]);
  const now = JSON.parse(kept.kept['soar.v5']);
  assert.deepEqual(now.settings, { ...old.settings, fov: 90 });
  assert.deepEqual(now.records, { ...old.records, 3: { best: 44, medal: 'silver', splits: [], ghost: [1, 2, 3] } });
});

test('an Endless run keeps its ghost', () => {
  const save = new Save(storage()), storm = { id: 4, ...endless };
  save.submit(storm, 2000, [], [7, 8, 9]);
  assert.equal(save.submit(storm, 1000, [], [1, 1, 1]).better, false);
  assert.deepEqual(save.records[4].ghost, [7, 8, 9]);
});

test('settings from outside come in clean', () => {
  const sane = { sensitivity: 1.5, invertY: true, fov: 90, shake: 0, steady: true, master: 1, music: 0, sfx: 0.5, touchSensitivity: 2, touchAssist: 0.1, touchOpacity: 0.3, haptics: false, orientation: 'portrait', touchLayout: null };
  assert.deepEqual(cleanSettings(sane), sane);
  assert.deepEqual(Object.keys(sane).sort(), [...SHARED_SETTINGS].sort());
  assert.deepEqual(cleanSettings({ quality: 'ultra', graphics: {}, frameLimit: '30', fps: true, autoPreset: 'low', autoScale: 1, autoGPU: 'x', shadows: 'low', admin: true }), {}, 'graphics and strangers stay out');
  assert.deepEqual(cleanSettings({ sensitivity: 1e9, fov: -4, master: 7, touchOpacity: 0 }), { sensitivity: 3, fov: 60, master: 1, touchOpacity: 0.2 });
  assert.deepEqual(cleanSettings({ sensitivity: '1', fov: NaN, invertY: 1, haptics: 'yes', orientation: 'sideways', touchLayout: 'x', music: null, sfx: {} }), {});
  for (const raw of [null, undefined, 5, 'fov', [], [1], JSON.parse('{"__proto__":{"fov":90}}')]) assert.deepEqual(cleanSettings(raw), {});
});

test('a touch layout from outside keeps its places and nothing else', () => {
  const huge = { landscape: { left: { x: 70, y: -1e9, size: 99, note: 'x'.repeat(1e5) } }, extra: Array(1e4).fill('x') };
  for (let i = 0; i < 1000; i++) huge.landscape[`more${i}`] = { x: 1, y: 1, size: 1 };
  const { touchLayout } = cleanSettings({ touchLayout: huge });
  assert.deepEqual(touchLayout.landscape.left, { x: 70, y: -4000, size: 2 });
  assert.ok(JSON.stringify(touchLayout).length < 4000);
  assert.deepEqual(cleanSettings({ touchLayout }).touchLayout, touchLayout, 'a clean one comes back the same');
});

test('listeners hear about settings and records only when they change', () => {
  const save = new Save(storage()), heard = [], stop = save.listen((what) => heard.push(what));
  save.change({ fov: 70 });
  save.change({ ...save.settings });
  save.submit({ id: 1, ...timed }, 40, [], [1, 2, 3]);
  save.submit({ id: 1, ...timed }, 50, [], [1, 2, 3]);
  assert.deepEqual(heard, ['settings', 'records']);
  stop();
  save.change({ fov: 71 });
  assert.equal(heard.length, 2);
});

test('a ghost retraces the run it was recorded from', () => {
  const recorder = new Recorder(), at = (t) => new Vector3(Math.sin(t) * 40, 10 + t * 3, -60 * t);
  for (let t = 0; t < 10; t += 1 / 120) recorder.sample(t, at(t));
  const ghost = new Ghost(JSON.parse(JSON.stringify(recorder.data))), p = new Vector3(), v = new Vector3();
  for (const t of [0.5, 3.21, 7.77]) {
    assert.equal(ghost.sample(t, p, v), true);
    assert.ok(p.distanceTo(at(t)) < 1, `${p.distanceTo(at(t)).toFixed(2)} m off at ${t} s`);
  }
  assert.equal(ghost.sample(60, p, v), false);
});
