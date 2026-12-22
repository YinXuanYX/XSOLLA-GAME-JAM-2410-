import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLIGHT } from '../src/core/constants.js';
import { FLAG, MOTION, packMotion, unpackMotion } from '../src/net/protocol.js';
import { Racer } from '../src/race/Racer.js';
import { Pilot } from '../src/game/pilot.js';
import { Motion, blankSample } from '../src/race/motion.js';
import { Level } from '../src/world/level.js';
import { rng } from '../src/core/noise.js';

const course = {
  id: 9, name: 'Test', biome: 'dawn', endless: false, props: [['plateau', 0, 0, -4.4]],
  path: Array.from({ length: 13 }, (_, i) => [Math.sin(i * 0.9) * 40, i ? 14 : 3, -i * 100]),
  lanterns: Array.from({ length: 16 }, (_, i) => ({ s: 62 + i * 71, side: i % 2 ? 'right' : 'left' })),
  gates: [{ s: 400 }, { s: -14, finish: true, radius: 20 }],
};

// Flies a bot, sends its motion 20 times a second over a line with delay and jitter, and
// compares what a rival's screen shows with where the bot really is.
function watch({ delay, jitter, loss = 0 }) {
  const run = new Racer(new Level(course)), pilot = new Pilot(run, { skill: 0.9 }), random = rng(3);
  const motion = new Motion(), out = blankSample(), air = [], errors = [], jerks = [];
  run.begin();
  let sent = -1, last = null;
  for (let ms = 0; ms < 12000 && run.state !== 'finished'; ms += FLIGHT.STEP * 1000) {
    run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    const { flight } = run, h = flight.hooks;
    if (ms - sent >= 50) {
      sent = ms;
      const flags = (h.left.active ? FLAG.left : 0) | (h.right.active ? FLAG.right : 0);
      const [snap] = unpackMotion(packMotion(MOTION.down, [{ id: 1, t: ms, flags, position: flight.position, velocity: flight.velocity, yaw: 0, s: run.s, flow: 0, left: h.left.anchor, right: h.right.anchor }]), MOTION.down);
      if (random() >= loss) air.push({ snap, at: ms + delay + random() * jitter });
    }
    while (air.length && air[0].at <= ms) motion.push(air.shift().snap, ms);
    if (ms < 2500 || !motion.sample(ms, out, FLIGHT.STEP)) continue;
    errors.push(out.position.distanceTo(flight.position));
    if (last) jerks.push(out.position.distanceTo(last) - flight.speed * FLIGHT.STEP);
    last = out.position.clone();
  }
  errors.sort((a, b) => a - b);
  return { median: errors[errors.length >> 1], worst: errors.at(-1), p95: errors[Math.floor(errors.length * 0.95)], jerk: Math.max(...jerks.map(Math.abs)), n: errors.length };
}

test('a rival is drawn where they are, not where they were', () => {
  const good = watch({ delay: 30, jitter: 25 });
  assert.ok(good.n > 500);
  assert.ok(good.median < 0.8, `median ${good.median.toFixed(2)} m`);
  assert.ok(good.p95 < 2.5, `p95 ${good.p95.toFixed(2)} m`);
});

test('a bad connection stays smooth and close', () => {
  const bad = watch({ delay: 90, jitter: 70, loss: 0.05 });
  assert.ok(bad.p95 < 8, `p95 ${bad.p95.toFixed(2)} m`);
  assert.ok(bad.jerk < 1.6, `jumps ${bad.jerk.toFixed(2)} m in a step`);
});

test('a respawn is a cut, not a slide across the map', () => {
  const motion = new Motion(), out = blankSample(), zero = { x: 0, y: 0, z: 0 };
  const snap = (t, z) => ({ id: 1, t, flags: 0, position: { x: 0, y: 0, z }, velocity: zero, yaw: 0, s: 0, flow: 0, left: zero, right: zero });
  for (let t = 0; t < 500; t += 50) motion.push(snap(t, -900), t + 30);
  motion.push(snap(500, -400), 530);
  motion.sample(540, out, 0.016);
  assert.equal(out.position.z, -400);
});
