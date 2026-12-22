import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLAG, ITEMS, MOTION, cleanCode, cleanName, packMotion, rollItem, unpackMotion } from '../src/net/protocol.js';

const snap = (over = {}) => ({
  id: 4, t: 12345, flags: FLAG.right | FLAG.ward, position: { x: -1234.5, y: 87.25, z: -2890.75 }, velocity: { x: 71.33, y: -20.5, z: 3 },
  yaw: 2.5, s: 2222.25, flow: 0.6, left: { x: 0, y: 0, z: 0 }, right: { x: -1160.5, y: 150, z: -2860 }, ...over,
});
const near = (a, b, by) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

test('motion survives the trip', () => {
  const [a, b] = unpackMotion(packMotion(MOTION.down, [snap(), snap({ id: 5, t: -900, yaw: -7 })]), MOTION.down);
  assert.deepEqual([a.id, a.t, a.flags], [4, 12345, FLAG.right | FLAG.ward]);
  for (const k of ['x', 'y', 'z']) {
    near(a.position[k], snap().position[k], 0.001);
    near(a.velocity[k], snap().velocity[k], 0.01);
    near(a.right[k], snap().right[k], 0.01);
  }
  near(a.yaw, 2.5, 0.001);
  near(b.yaw, -7 + Math.PI * 2, 0.001);
  assert.equal(b.t, -900);
});

test('bytes that are not motion are refused', () => {
  const good = packMotion(MOTION.up, [snap()]);
  assert.equal(unpackMotion(good, MOTION.down), null);
  assert.equal(unpackMotion(good.slice(0, 20), MOTION.up), null);
  assert.equal(unpackMotion(new ArrayBuffer(0), MOTION.up), null);
  assert.equal(unpackMotion(packMotion(MOTION.up, [snap({ position: { x: NaN, y: 0, z: 0 } })]), MOTION.up), null);
});

test('the leader never rolls a bolt and the last racer often does', () => {
  const rolls = (rank) => Array.from({ length: 200 }, (_, i) => rollItem(rank, 8, i / 200));
  assert.ok(!rolls(0).includes('bolt'));
  assert.ok(rolls(7).filter((k) => k === 'bolt').length > 40);
  for (const kind of [...rolls(0), ...rolls(7)]) assert.ok(ITEMS[kind]);
});

test('names and codes are cleaned', () => {
  assert.equal(cleanName('  <b>Zoë</b>\n\u202Ethe   fast one!! '), 'bZoëb the fast');
  assert.equal(cleanName('<>'), '');
  assert.equal(cleanCode(' ki-te9x'), 'KITE');
});
