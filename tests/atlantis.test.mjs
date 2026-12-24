import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Run } from '../src/game/run.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer } from '../src/race/Racer.js';
import { Race } from '../server/Race.js';
import { castBots } from '../server/bots.js';
import { rng } from '../src/core/noise.js';
import { Fighters } from '../src/world/maps/atlantis/fighters.js';
import { Level } from '../src/world/level.js';
import { COURSES, RACE_LIST } from '../src/world/courses.js';
import { readBakes } from '../tools/bakes.mjs';

const course = COURSES[10], level = new Level(course, readBakes()[10]);
const finish = level.gates.at(-1);

test('full-speed blasts bounce off both terrace ends, the outer reef, road and cave', () => {
  const { flight } = new Racer(level, { solo: true });
  for (const [from, direction, name] of [
    [[0,-234,-1330], [1,0,0], 'pitTerrace'],
    [[0,-234,-910], [-1,0,0], 'pitTerrace'],
    [[-90,-140,-860], [-1,0,0], 'reefRidge'],
    [[0,-110,-65], [0,-1,0], 'tideRoad'],
    [[0,-225,-1460], [1,0,0], 'atlantisGeode0'],
  ]) {
    const hit = level.solids.raycast(new Vector3(...from), new Vector3(...direction), 120,
      { point: new Vector3(), normal: new Vector3() });
    assert.equal(hit?.item.prefab.name, name);
    // A single unchecked step would end well beyond the surface.
    flight.reset(hit.point.clone().addScaledVector(hit.normal, 2.1),
      hit.normal.clone().multiplyScalar(-course.clash.recoilSpeed));
    flight.step(FLIGHT.STEP, {});
    assert.ok(flight.velocity.dot(hit.normal) > 0, name);
    assert.ok(flight.position.clone().sub(hit.point).dot(hit.normal) >= FLIGHT.RADIUS - .001, name);
  }
});

test('hooking a manta gives one immediate boost even with both hooks', () => {
  for (const solo of [true, false]) {
    const run = new Racer(level, { solo });
    run.begin();
    run.carry();
    const ray = run.rides[0], eye = run.flight.position.clone();
    assert.equal(ray.plan.name, 'Manta ray');
    assert.ok(!ray.out && ray.s < 100);
    const aim = ray.position.clone().sub(eye).normalize();
    run.step(FLIGHT.STEP, { eye, aim, left: true, right: true, yaw: 0, moveX: 0, moveZ: 0 });
    assert.equal(run.tow.left.rival, ray);
    assert.equal(run.drain().filter(e => e.type === 'rideBoost').length, 1);
    assert.ok(run.flight.speed >= ray.plan.hookBoost);
    run.time = 20;
    run.carry();
    assert.equal(run.rides.filter(r => r.plan.to === 760).length, 5);
    const caveRay = run.rides.at(-1);
    assert.ok(!caveRay.out && caveRay.s > 1440 && caveRay.s < 2622);
  }
});

test('both tridents meet above the racing line exactly when the pressure wave starts', () => {
  const fighters = new Fighters(course.clash.center);
  try {
    for (const age of [-Infinity, -0.5, 0, 0.5]) {
      fighters.update(age, 16);
      fighters.root.updateMatrixWorld(true);
      for (const fighter of fighters.pair) {
        const tip = new Vector3(18, 0, 0).applyMatrix4(fighter.bones[3].matrixWorld).applyMatrix4(fighter.mesh.matrixWorld);
        const distance = tip.distanceTo(fighters.root.position);
        assert.ok(age === 0 ? distance < 0.001 : distance > 1);
      }
    }
  } finally { fighters.dispose(); }
});

test('one charge, one impact, one push, then one second of wet vision in a complete solo race', () => {
  const run = new Racer(level, { solo: true }), pilot = new Pilot(run, { skill: 1, seed: 5 });
  const events = [];
  let wet = 0, caveSpeed = 0;
  for (let i = 0; i < 60 / FLIGHT.STEP && run.state !== 'finished'; i++) {
    run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    for (const e of run.drain()) {
      if (['cityRise', 'clashCharge', 'clash', 'shockwave', 'breach'].includes(e.type)) events.push(e.type);
      if (e.type === 'cityRise') assert.ok(run.s >= 76 && run.s < 80);
      if (e.type === 'clash') assert.ok(run.s > 1180 && run.s < 1250);
      if (e.type === 'shockwave') assert.ok(run.flight.velocity.z < -500);
      if (e.type === 'breach') assert.ok(run.flight.previous.y < 0 && run.flight.position.y >= 0);
    }
    if (run.inCurrent && run.s > 1860 && run.s < 2060) caveSpeed = Math.max(caveSpeed, run.flight.speed);
    if (run.breach > 1e-6) wet += FLIGHT.STEP;
  }
  assert.equal(run.state, 'finished');
  assert.deepEqual(events, ['cityRise', 'clashCharge', 'clash', 'shockwave', 'breach']);
  assert.ok(caveSpeed > FLIGHT.CAP + 10);
  assert.ok(Math.abs(wet - 1) < FLIGHT.STEP);
  run.restart();
  assert.equal(run.clash.at, Infinity);
  assert.equal(run.breach, 0);
});

test('the first racer schedules a single clash for both humans and server bots, including reconnects', () => {
  const random = rng(42), messages = [], replies = [];
  const race = new Race({ level, racers: [{ id: 1, slot: 0 }, { id: 2, slot: 1 },
    { id: 3, slot: 2, character: castBots('mixed', 1, random)[0] }],
    startAt: 0, now: 0, limit: 120000, random, emit: m => messages.push(m), tell: (id, m) => replies.push(m) });
  function move(id, s) {
    const t = Math.round(s / 73 * 1000);
    race.move(id, { s, t, flags: 0, position: level.flown(s), velocity: level.track.tangent(s).multiplyScalar(73) }, t);
    return t;
  }
  for (const [index, gate] of level.gates.slice(0, 4).entries()) {
    for (const id of [1, 2]) {
      const now = move(id, gate.s);
      race.gate(id, { index, t: now / 1000 }, now);
    }
  }
  assert.equal(race.clash, undefined);
  move(2, 996);
  const first = race.clash;
  assert.ok(Math.abs(first.at - (1144 / 73 + 1)) < .001);
  move(1, 1010);
  assert.deepEqual(messages.filter(m => m.type === 'clashAt'), [first]);
  assert.equal(first.at, race.entries.get(3).bot.racer.clash.at);
  race.resume(1);
  assert.ok(replies.includes(first));
});

test('the bubble adds the same radial impulse on either side, including outside the arena', () => {
  for (const offset of [[0,0,-45],[0,0,45],[300,-40,120]]) {
    const run = new Racer(level, { shared: true });
    const delta = new Vector3(...offset), initial = new Vector3(7,3,-75);
    run.flight.reset(run.clash.center.clone().add(delta), initial);
    run.clash.at = 10;
    run.time = 10 + (delta.length()+1) / course.clash.speed;
    run.clash.step(run);
    const expected = initial.addScaledVector(delta.normalize(), 520);
    assert.ok(run.flight.velocity.distanceTo(expected) < 1e-6);
  }
});

test('the bubble front pushes approaching racers outside the arena back along the route', () => {
  const run = new Racer(level, { shared: true });
  run.s = 780;
  const direction = level.track.tangent(run.s);
  run.flight.reset(level.flown(run.s), direction.clone().multiplyScalar(80));
  const distance = run.flight.position.distanceTo(run.clash.center);
  assert.ok(distance > 350);
  run.clash.at = 10;
  run.time = 10 + (distance + 1) / course.clash.speed;
  run.clash.step(run);
  assert.ok(run.flight.velocity.dot(direction) < -100);
});

test('the expanding front hits racers at different times, only once each, and stops at maximum range', () => {
  const plan = course.clash;
  for (const offset of [20, -100, plan.radius + 10]) {
    const run = new Racer(level, { shared: true });
    run.clash.at = 10;
    run.flight.position.copy(run.clash.center).x += offset;
    run.time = 10 + (Math.abs(offset) - 1) / plan.speed;
    run.clash.step(run);
    assert.equal(run.flight.velocity.length(), 0);
    run.time += 2 / plan.speed;
    run.clash.step(run);
    const once = run.flight.velocity.clone();
    if (offset > plan.radius) assert.equal(once.length(), 0);
    else assert.ok(offset * once.x > 0);
    run.clash.step(run);
    assert.deepEqual(run.flight.velocity, once);
  }
});

test('Atlantis descends through the pits and caves and breaks the surface once before the finish', () => {
  assert.ok(RACE_LIST.includes(course));
  assert.ok(level.spawn.y < course.waterline);
  assert.ok(level.flown(1180).y < level.spawn.y - 90);
  assert.ok(level.flown(1800).y < level.flown(1180).y);
  const dry = level.line.findIndex(p => p.y > course.waterline);
  assert.ok(level.lineS[dry] > 2900 && level.lineS[dry] < 3100);
  assert.ok(level.line.slice(dry).every(p => p.y > course.waterline));
  assert.ok(finish.finish && finish.position.y - finish.radius > course.waterline);
  const statues = level.placements.find(p => p.name === 'tideGuardians');
  const arch = level.placements.find(p => p.name === 'greatArch');
  assert.ok(finish.position.clone().sub(statues.position).dot(finish.normal) > 50);
  assert.ok(arch.position.distanceTo(finish.position) < 19);
  assert.ok(level.waymarks.every(p => p.s < 1180));
});

test('going under the finish returns the racer to the last checkpoint', () => {
  const run = new Run(level);
  run.s = finish.s;
  run.nextGate = level.gates.length - 1;
  run.checkpoint = run.nextGate - 1;
  run.flight.reset(finish.position.clone().setY(course.waterline - 2).addScaledVector(finish.normal, 5), new Vector3());
  run.step(FLIGHT.STEP, { yaw: 0, moveX: 0, moveZ: 0, eye: new Vector3(), aim: new Vector3(0,0,-1) });
  assert.equal(run.state, 'dead');
  run.respawn();
  assert.ok(run.flight.position.y > course.waterline);
  assert.equal(run.nextGate, level.gates.length - 1);
});
