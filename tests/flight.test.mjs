import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { FixedClock } from '../src/core/clock.js';
import { FLIGHT } from '../src/core/constants.js';
import { Flight } from '../src/core/flight.js';

const still = { yaw: 0, moveX: 0, moveZ: 0 };

// Flies one swing the way the game does at a given screen refresh rate.
function swing(hz, seconds = 1.5) {
  const flight = new Flight(null), clock = new FixedClock();
  let steps = 0;
  flight.reset(new Vector3());
  flight.attach('left', new Vector3(0, 20, -80));
  const speeds = [];
  for (let frame = 0; frame < Math.round(seconds * hz); frame++) {
    clock.advance(1 / hz, (dt) => {
      if (++steps === 84) { flight.release('left'); flight.attach('right', new Vector3(24, 34, -150)); }
      if (steps === 150) flight.release('right');
      flight.step(dt, steps > 150 ? { yaw: 0, moveX: 1, moveZ: 0 } : still);
      speeds.push(flight.speed);
    });
  }
  return { flight, speeds, steps };
}

test('every refresh rate flies the same arc', () => {
  const reference = swing(120);
  for (const hz of [30, 60, 75, 144, 165, 240]) {
    const run = swing(hz);
    assert.ok(Math.abs(run.steps - reference.steps) <= 1, `${hz} Hz ran ${run.steps} steps, not ${reference.steps}`);
    const n = Math.min(run.steps, reference.steps) - 1;
    assert.equal(run.speeds[n], reference.speeds[n], `${hz} Hz speed differs after step ${n}`);
  }
});

test('one hook keeps the pull players liked at 165 Hz', () => {
  // Measured on the old build at 165 Hz: 60 m/s after 0.40 s and the 75 m/s cap by 0.6 s.
  const { speeds } = swing(120, 0.6);
  const reach = speeds.findIndex((v) => v >= 60) * FLIGHT.STEP;
  assert.ok(reach > 0.33 && reach < 0.46, `reached 60 m/s after ${reach.toFixed(2)} s`);
  assert.ok(Math.abs(speeds.at(-1) - 75) < 2, `${speeds.at(-1)} m/s after 0.6 s`);
});

test('letting go keeps all your speed', () => {
  const flight = new Flight(null);
  flight.attach('left', new Vector3(0, 30, -60));
  for (let i = 0; i < 50; i++) flight.step(FLIGHT.STEP, still);
  const before = flight.velocity.clone();
  flight.release('left');
  assert.deepEqual(flight.velocity.toArray(), before.toArray());
});

test('a hook overhead stops a fast fall within a quarter second', () => {
  const flight = new Flight(null);
  flight.reset(new Vector3(), new Vector3(0, -40, 0));
  flight.attach('right', new Vector3(0, 60, 0));
  for (let i = 0; i < 30; i++) flight.step(FLIGHT.STEP, still);
  assert.ok(flight.velocity.y > 0, `still falling at ${flight.velocity.y}`);
});
