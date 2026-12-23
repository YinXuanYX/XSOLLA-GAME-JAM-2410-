import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Ghost, Recorder, Save, medalFor, nextMedal } from '../src/game/save.js';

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

test('a save from the old address moves in, and the better record stays', () => {
  const courses = [{ id: 1 }, { id: 2, slot: '2b' }, { id: 3 }, { id: 4, endless: true }], record = (best) => ({ best });
  const old = { settings: { fov: 81 }, records: { 1: record(33), '2b': record(50), 4: record(900) } };
  const fresh = new Save();
  fresh.adopt(old, courses);
  assert.equal(fresh.settings.fov, 81);
  assert.deepEqual(fresh.records, old.records);
  const played = new Save();
  Object.assign(played, { blank: false, records: { 1: record(30), '2b': record(60), 3: record(70), 4: record(1200) } });
  played.adopt(old, courses);
  assert.equal(played.settings.fov, 68, 'settings changed at the new address are kept');
  assert.deepEqual(played.records, { 1: record(30), '2b': record(50), 3: record(70), 4: record(1200) });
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
