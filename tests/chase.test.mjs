import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { rng } from '../src/core/noise.js';
import { Pilot } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import { chaseOf } from '../src/world/chase/index.js';
import book from '../src/world/chase/legs.js';
import { LEGS, SEEDS, SQUALL, codeOf, seedOf } from '../src/world/chase/plan.js';
import { readBakes } from '../tools/bakes.mjs';

const bakes = readBakes(), seeds = Array.from({ length: 10 }, (_, i) => (i * 2654435761 + 4321) % SEEDS), chases = seeds.map((seed) => chaseOf(seed, bakes));
const routeOf = ({ stretches }) => stretches.map((s) => `${s.map}:${s.a}-${s.b} ${s.way?.kind} ${s.way?.turn}`).join(' ');

test('every seed gives a chase of its own, and always the same one', () => {
  assert.equal(new Set(chases.map(routeOf)).size, seeds.length);
  const again = chaseOf(seeds[3], bakes);
  assert.equal(routeOf(again), routeOf(chases[3]));
  assert.deepEqual(again.course.path, chases[3].course.path);
  for (const seed of [0, 1, SEEDS - 1, ...seeds]) assert.equal(seedOf(codeOf(seed)), seed);
  for (const wrong of ['', 'ABC', 'ABCDEF', 'ABCD1', null]) assert.equal(seedOf(wrong), null);
});

test('a chase is made of proven stretches only, and never shows the same map twice in a row', () => {
  const proven = new Set([...book.starts, ...book.legs].map((l) => `${l.map}:${l.a}-${l.b}`)), met = new Set();
  for (const { stretches } of chases) {
    assert.equal(stretches.length, LEGS);
    stretches.forEach((s, i) => {
      assert.ok(proven.has(`${s.map}:${s.a}-${s.b}`));
      assert.notEqual(s.map, stretches[i - 1]?.map);
      met.add(s.map);
    });
  }
  assert.deepEqual([...met].sort((a, b) => a - b), [...book.maps].sort((a, b) => a - b));
});

// tools/legs.mjs lets its bots into every stretch from up to 12 m off the middle of the squall before it. Nobody may get
// there further off than that, or what follows might be out of reach.
test('a squall brings you to its middle from wherever it catches you', () => {
  const r = rng(7), at = new Vector3(), way = new Vector3();
  let carried = 0;
  for (let i = 0; i < 240; i++) {
    const level = chases[i % chases.length], leg = 1 + Math.floor(r() * (LEGS - 1)), seam = level.stretches[leg].from, run = new Run(level), pilot = new Pilot(run, { skill: r(), seed: i + 1 });
    const angle = r() * Math.PI * 2, far = (SQUALL.radius - 4) * Math.sqrt(r()), from = seam - SQUALL.half + 2 + r() * 6;
    run.state = 'running';
    run.nextGate = level.gates.findIndex((g) => g.s > seam);
    run.checkpoint = run.nextGate - 1;
    run.flight.reset(level.track.place(from, Math.cos(angle) * far, Math.sin(angle) * far, at), way.copy(level.track.tangent(from)).multiplyScalar(r.range(20, 90)).add({ x: r.range(-55, 55), y: r.range(-55, 55), z: r.range(-55, 55) }));
    run.s = from;
    level.enter(from);
    let lost = false;
    for (let k = 0; k < 60 * 8 && !lost && run.s < seam; k++) {
      run.wall = -1e9;
      run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      lost = run.drain().some((e) => e.type === 'die');
    }
    // Whoever it does not reach falls and gets another go.
    if (lost || run.s < seam) continue;
    carried++;
    const off = at.subVectors(run.flight.position, level.track.at(run.s)).length();
    assert.ok(off < 4, `${off.toFixed(1)} m off, thrown in ${far.toFixed(0)} m off before ${level.stretches[leg].map}:${level.stretches[leg].a} of ${codeOf(level.seed)}`);
    assert.ok(run.flight.speed > 88, `${run.flight.speed.toFixed(0)} m/s`);
  }
  assert.ok(carried > 200, `${carried} of 240 carried`);
});
