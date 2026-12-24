import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CHAT, FLAG, ITEMS, MOTION, cleanChat, cleanCode, cleanName, mayChat, packMotion, rollItem, unpackMotion } from '../src/net/protocol.js';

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

test('extreme recoil and normal flight coexist in one motion packet', () => {
  const fast = snap({ velocity: { x: -365, y: 5.5, z: 520 } });
  const [a, b] = unpackMotion(packMotion(MOTION.down, [fast, snap()]), MOTION.down);
  assert.deepEqual(a.velocity, fast.velocity);
  assert.deepEqual(b.velocity, snap().velocity);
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

test('a chat line keeps what people write and loses what breaks the page', () => {
  assert.equal(cleanChat('  gg  wp!\n\t<b>nice</b> '), 'gg wp! <b>nice</b>');
  assert.equal(cleanChat('ok 👨‍👩‍👧 ❤️ né 你好'), 'ok 👨‍👩‍👧 ❤️ né 你好');
  assert.equal(cleanChat('\u202Eabc\u200B\u0000'), 'abc');
  assert.equal(cleanChat('z\u0335\u0321\u0322\u0327\u0328\u0329'), 'z\u0335\u0321\u0322');
  assert.equal(cleanChat('z\u0335\u0321\u200D\u0322\u200D\u0327\u0328'), 'z\u0335\u0321\u200D', 'joiners do not make room for more accents');
  for (const blank of [' \n\u200B ', '\u200D', '\uFE0F', '\u2800\u2800', '\u0301', '\u3164']) assert.equal(cleanChat(blank), '', JSON.stringify(blank));
  assert.equal(cleanChat(null), '');
  assert.equal([...cleanChat('😂'.repeat(500))].length, CHAT.length);
  assert.ok(cleanChat('a\uD800b').isWellFormed());
});

test('a few quick chat lines are fine, a flood has to wait', () => {
  const sent = [];
  for (let i = 0; i < CHAT.burst; i++) assert.equal(mayChat(sent, i), true);
  assert.equal(mayChat(sent, 100), false);
  assert.equal(mayChat(sent, CHAT.windowMs - 1), false);
  assert.equal(mayChat(sent, CHAT.windowMs - 1, 1500), true, 'the server lets a bunched up line through');
  assert.equal(mayChat(sent, CHAT.windowMs * 3), true);
});
