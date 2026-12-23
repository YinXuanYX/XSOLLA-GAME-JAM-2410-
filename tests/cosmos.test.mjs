import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Run } from '../src/game/run.js';
import { RACE_LIST, COURSE_LIST, COURSES } from '../src/world/courses.js';
import { Racer } from '../src/race/Racer.js';
import { resolveQuality } from '../src/render/quality.js';
import { Level } from '../src/world/level.js';
import { CREW, PEEK } from '../src/world/maps/cosmos/crew.js';
import { Decor, insideShip } from '../src/world/maps/cosmos/decor.js';
import { CAPITALS, SQUADS, capitalAt, fighterAt } from '../src/world/maps/cosmos/fleet.js';
import { BREECH, BOW, DOORS, GALLERY_END, HANGAR_END, MAW, STERN } from '../src/world/maps/cosmos/route.js';
import { readBakes } from '../tools/bakes.mjs';

const bakes = readBakes(), level = new Level(COURSES[8], bakes[8]), first = new Level(COURSES[1], bakes[1]), { course, track, solids } = level;
const idle = () => ({ yaw: 0, moveX: 0, moveZ: 0, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3(0, 0, -1) });
const toLine = (p) => Math.min(...level.line.map((q) => q.distanceTo(p)));

test('Nebula Reach is open to solo flights, votes, cups and bots', () => {
  assert.deepEqual([course.id, course.name, course.biome, course.race, course.endless], [8, 'Nebula Reach', 'cosmos', true, false]);
  assert.ok(COURSE_LIST.includes(course) && RACE_LIST.includes(course));
  assert.ok(track.length > 3200 && track.length < 3400, `${track.length.toFixed(0)} m`);
});

// How fast something falls after a second without a hook, high over the course.
function fall(where, Kind, options) {
  const run = new Kind(where, options), p = where.track.place(120, 0, 160, new Vector3());
  run.state = 'running';
  run.flight.reset(p, new Vector3());
  run.s = 120;
  for (let i = 0; i < 120; i++) run.step(FLIGHT.STEP, idle());
  return -run.flight.velocity.y;
}

test('things fall at 0.45 of the usual rate here, and exactly as ever on course 1', () => {
  assert.equal(course.gravity, 0.45);
  assert.equal(COURSES[1].gravity, undefined);
  for (const [Kind, options] of [[Run], [Racer, { solo: true }], [Racer, { slot: 3 }]]) {
    const light = fall(level, Kind, options), usual = fall(first, Kind, options);
    assert.ok(Math.abs(usual - FLIGHT.GRAVITY) < FLIGHT.GRAVITY * 0.08, `${Kind.name} falls at ${usual.toFixed(2)} on course 1`);
    assert.ok(Math.abs(light / usual - 0.45) < 0.03, `${Kind.name} falls at ${(light / usual).toFixed(3)} of that`);
  }
  // Without a field of its own the flight model gets nothing at all, so the other courses stay as they were to the bit.
  const run = new Run(first), seen = [], { step } = run.flight;
  run.flight.step = function spy(dt, input, field) { seen.push(field); return step.call(this, dt, input, field); };
  for (let i = 0; i < 30; i++) run.step(FLIGHT.STEP, idle());
  assert.ok(seen.length === 30 && seen.every((field) => field === null));
});

test('the way only ever leads forward and never comes near itself again', () => {
  const at = [];
  for (let s = 0; s <= track.length; s += 10) { assert.ok(track.tangent(s, new Vector3()).z < -0.35, `turns back at ${s}`); at.push(track.at(s, new Vector3()).clone()); }
  for (let i = 0; i < at.length; i++) for (let j = i + 30; j < at.length; j++) assert.ok(at[i].distanceTo(at[j]) > 150, `${i * 10} m and ${j * 10} m lie side by side`);
});

test('lanterns take turns, hang in the open and can be seen from the line', () => {
  level.lanterns.forEach((l, i, all) => {
    if (i) assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s}`);
    assert.ok(solids.nearest(l.home, 5) >= 5, `lantern at ${l.s} is stuck in something`);
    if (l.s > 60) assert.equal(solids.blocked(level.flown(l.s - 45, new Vector3()), l.home, 4), false, `lantern at ${l.s} is hidden`);
  });
});

test('eight racers stand on a flat, empty deck', () => {
  const hit = { point: new Vector3(), normal: new Vector3() };
  for (let slot = 0; slot < 8; slot++) {
    const p = level.gridAt(slot), floor = solids.raycast(p, new Vector3(0, -1, 0), 8, hit);
    assert.ok(floor && Math.abs(p.y - 1 - hit.point.y) < 0.25, `slot ${slot} stands ${floor ? (p.y - 1 - hit.point.y).toFixed(2) : 'nowhere'}`);
    p.y += 1.5;
    assert.equal(solids.nearest(p, 2.2), Infinity, `something is in the way of slot ${slot}`);
  }
});

test('relics keep clear of gates and walls, and the podium has room', () => {
  assert.equal(course.relics.length, 8);
  for (const { s, position } of level.relics) {
    for (const g of level.gates) assert.ok(Math.abs(g.s - s) >= 25, `relics at ${s} sit on the gate at ${g.s}`);
    assert.equal(solids.nearest(position, 4), Infinity, `relic at ${s} is in a wall`);
  }
  const forward = track.tangent(track.length, new Vector3()).setY(0).normalize(), stage = track.place(track.length, 0, 3).clone().addScaledVector(forward, 46);
  assert.equal(solids.nearest(stage, 14), Infinity, 'something stands where the podium appears');
});

test('boost rings hang in the open and off the safe line', () => {
  assert.ok(level.pads.length >= 8);
  for (const pad of level.pads) {
    assert.ok(solids.nearest(pad.position, pad.radius) >= pad.radius, `ring at ${pad.s} touches a wall`);
    assert.ok(toLine(pad.position) > pad.radius, `the safe line goes through the ring at ${pad.s}`);
  }
});

test('there is always a ship to catch, in the same place for everybody', () => {
  const kinds = level.rides.map((r) => r.kind);
  assert.deepEqual(kinds, ['convoy', 'interceptor', 'freighter']);
  const mine = new Racer(level, { slot: 0 }), yours = new Racer(level, { slot: 7 }), out = kinds.map(() => 0);
  // One of them gets to a moment step by step, the other jumps straight to it.
  for (let t = 0; t < 40; t += 0.1) {
    mine.time = t; mine.carry();
    if (Math.round(t * 10) % 7 === 0) { yours.time = t; yours.carry(); yours.rides.forEach((r, i) => { assert.ok(r.position.equals(mine.rides[i].position) && r.velocity.equals(mine.rides[i].velocity) && r.out === mine.rides[i].out); }); }
    mine.rides.forEach((r, i) => { out[i] += r.out ? 0.1 : 0; });
  }
  out.forEach((gap, i) => assert.ok(gap < 2, `no ${kinds[i]} for ${gap.toFixed(1)} of 40 s`));
  for (const { from, to, r, u, speed, every, kind } of level.rides) {
    assert.ok(every * speed > to - from, `${kind} jumps back while someone may be hooked`);
    for (let s = from; s <= to; s += 6) assert.equal(solids.nearest(track.place(s, r, u, new Vector3()), 10), Infinity, `${kind} hits something at ${s}`);
  }
});

test('a hook on a passing ship pulls you ahead', () => {
  const run = new Racer(level, { solo: true }), input = idle(), ride = run.rides[0];
  run.state = 'running';
  // Behind and below the convoy, looking straight at its hook.
  for (run.time = 0; ride.out || ride.s < 560; run.time += FLIGHT.STEP) run.carry();
  run.flight.reset(ride.position.clone().addScaledVector(track.tangent(ride.s, new Vector3()), -34).setY(ride.position.y - 12), track.tangent(ride.s, new Vector3()).multiplyScalar(60));
  run.s = track.project(run.flight.position, ride.s);
  const from = run.flight.velocity.length();
  let towed = 0;
  for (let i = 0; i < 90; i++) { input.eye.copy(run.flight.position); input.aim.copy(ride.position).sub(input.eye).normalize(); input.left = true; run.step(FLIGHT.STEP, input); towed += run.tow.left?.rival === ride ? 1 : 0; }
  assert.ok(towed > 30, `held on for ${towed} steps`);
  assert.ok(run.flight.velocity.length() > from + 8, `from ${from.toFixed(0)} to ${run.flight.velocity.length().toFixed(0)} m/s`);
});

test('the hall is a clear bore from the maw to the doors', () => {
  const hit = { point: new Vector3(), normal: new Vector3() }, far = (p, d) => (solids.raycast(p, d, 200, hit) ? hit.point.distanceTo(p) : 200);
  assert.ok(MAW < 1300 && DOORS - MAW > 1000 && BOW - STERN > 1000, 'the ship is a kilometre long');
  for (let s = MAW + 4; s < DOORS; s += 6) {
    const flown = level.flown(s, new Vector3()), mid = track.place(s, 0, 0).clone().setY(flown.y), right = track.right(s, new Vector3()).clone(), up = new Vector3(0, 1, 0);
    const wide = far(mid, right) + far(mid, right.clone().negate()), tall = far(mid, up) + far(mid, up.clone().negate());
    assert.ok(wide >= 42 && tall >= 36, `${wide.toFixed(0)} by ${tall.toFixed(0)} m at ${s}`);
    assert.ok(solids.nearest(flown, 10) === Infinity, `something is ${solids.nearest(flown, 10).toFixed(1)} m from the flown line at ${s}`);
    if (s < DOORS - 8) assert.ok(insideShip(flown, 0), `the line leaves the ship at ${s}`);
  }
});

test('the breech fires you out of the stern', () => {
  const [beam] = level.currents;
  assert.ok(beam.from < BREECH && beam.to > DOORS && beam.speed > FLIGHT.CAP);
  const run = new Racer(level, { solo: true });
  run.state = 'running';
  run.flight.reset(level.flown(BREECH - 20, new Vector3()), track.tangent(BREECH - 20, new Vector3()).multiplyScalar(58));
  run.s = BREECH - 20;
  for (let i = 0; i < 120 * 4 && run.s < beam.to - 10; i++) run.step(FLIGHT.STEP, idle());
  assert.ok(run.s > DOORS + 40, `stopped at ${run.s.toFixed(0)}`);
  assert.ok(run.flight.velocity.length() > 86, `left at ${run.flight.velocity.length().toFixed(0)} m/s`);
});

test('everybody aboard stands well clear of the line and close enough to be seen', () => {
  const { aliens, beans } = CREW, act = (n) => beans.filter((b) => b.act === n);
  assert.ok(aliens.length >= 16 && beans.length >= 9);
  for (const { at, size, s } of [...aliens, ...beans]) {
    const d = toLine(new Vector3(at[0], at[1] + size / 2, at[2]));
    assert.ok(d >= 8 && d < 52, `someone at ${s.toFixed(0)} is ${d.toFixed(1)} m from the line`);
    assert.ok(s > HANGAR_END - 150 && s < GALLERY_END);
  }
  // Five colours at least, one who peeks out of the floor and one who is no longer aboard.
  assert.ok(new Set(beans.map((b) => b.tint.join())).size >= 5);
  assert.equal(act(2).length, 1);
  assert.ok(act(2)[0].tint[0] > 0.7 && act(2)[0].tint[1] < 0.1, 'the one in the vent wears red');
  assert.ok(PEEK.up > 1.5 && PEEK.up < PEEK.every - 0.8, 'it stays up long enough to be noticed, and hides again');
  const [lost] = act(3), hit = { point: new Vector3(), normal: new Vector3() }, p = new Vector3(...lost.at), way = level.flown(lost.s, new Vector3()).sub(p);
  assert.ok(solids.raycast(p, way.clone().normalize(), way.length(), hit), 'there is glass between you and the one outside');
});

test('the fleet never comes near the way, nor flies into anything', () => {
  const m = new Matrix4(), p = new Vector3();
  for (const squad of SQUADS) for (let t = 0; t < squad.length / squad.speed; t += 0.2) for (let i = 0; i < 5; i++) {
    p.setFromMatrixPosition(fighterAt(squad, i, t, m));
    assert.ok(toLine(p) > 30, `a fighter is ${toLine(p).toFixed(0)} m from the line`);
    assert.ok(solids.nearest(p, 9) === Infinity, `a fighter flies into something at ${p.toArray().map(Math.round)}`);
  }
  for (const ship of CAPITALS) {
    const half = ship.kind === 'cruiser' ? 215 : 95, wide = ship.kind === 'cruiser' ? 58 : 40;
    for (let t = 0; t < 400; t += 8) { capitalAt(ship, t, p); for (let u = -half; u <= half; u += 20) assert.ok(toLine(p.clone().addScaledVector(ship.dir, u)) - wide > 30, `a ${ship.kind} blocks the way`); }
  }
});

test('on Low the whole map with everything that moves fits a phone', () => {
  const decor = new Decor(level), count = () => {
    let triangles = 0, draws = 0;
    for (const root of [decor.root, decor.fx]) root.traverse((o) => {
      const g = o.geometry;
      if (!g) return;
      draws++;
      if (!o.isPoints) triangles += ((g.index?.count ?? g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.instanceMatrix.count : g.instanceCount ?? 1);
    });
    return { triangles, draws };
  };
  decor.setQuality(resolveQuality({ quality: 'low' }));
  // As if every wall were made of glass and you looked at all of it at once.
  const low = count();
  assert.ok(low.triangles < 230000, `${Math.round(low.triangles)} triangles`);
  assert.ok(low.draws < 50, `${low.draws} draws`);
  decor.setQuality(resolveQuality({ quality: 'ultraLow' }));
  assert.ok(count().triangles <= low.triangles);
  decor.dispose();
});
