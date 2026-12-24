import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Race } from '../server/Race.js';
import { FLIGHT } from '../src/core/constants.js';
import { rng } from '../src/core/noise.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer } from '../src/race/Racer.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { prefab } from '../src/world/prefabs.js';

const course = COURSES[6], baked = JSON.parse(readFileSync(new URL('../src/world/maps/caldera/baked.json', import.meta.url), 'utf8'));
const level = new Level(course, baked);

test('red and blue lanterns take turns the whole way', () => {
  level.lanterns.forEach((l, i, all) => i && assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s} m`));
});

test('nothing solid crowds the line between the start pad and the finish', () => {
  for (const [i, p] of level.line.entries()) if (level.lineS[i] > 60) assert.ok(level.solids.nearest(p, 9) === Infinity, `something is within 9 m at ${level.lineS[i].toFixed(0)} m`);
});

test('scenery that cannot be hit stays out of reach', () => {
  for (const [name, x, , z, scale] of course.distant) {
    const reach = prefab(name).geometry.boundingSphere.radius * scale * 0.5;
    const near = Math.min(...level.track.points.map((p) => Math.hypot(p.x - x, p.z - z)));
    assert.ok(near > reach + 90, `${name} at ${x}, ${z} is ${near.toFixed(0)} m from the line`);
  }
});

test('what throws you up never throws you into a rock', () => {
  const hit = { point: new Vector3(), normal: new Vector3() }, up = new Vector3(0, 1, 0);
  for (const pad of level.pads.filter((p) => p.lift)) assert.ok(!level.solids.raycast(pad.position.clone().setY(course.deathY + 4), up, 260, hit), `rock over the ${pad.kind} at ${pad.s} m`);
});

test('the server believes someone the mountain has shot out', () => {
  const id = 1, lag = 150, wire = [], race = new Race({ level, racers: [{ id, slot: 0, character: null }], startAt: 0, limit: 240000, now: -100, random: rng(1), emit() {}, tell() {} });
  const run = new Racer(level, { slot: 0 }), pilot = new Pilot(run, { skill: 1, seed: 5 }), zero = { x: 0, y: 0, z: 0 };
  let top = 0, now = 0;
  const hear = (until) => { for (; now < until; now += 50) { while (wire.length && wire[0].at + lag <= now) wire.shift().say(now); race.step(now); } };
  for (let i = 0; i < 120; i++) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
  run.begin();
  for (let step = 0; run.state !== 'finished' && run.time < 90; step++) {
    run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    const t = run.time, at = t * 1000;
    top = Math.max(top, run.flight.speed);
    for (const e of run.drain()) if (e.type === 'gate' && e.hit && !e.gate.finish) { const index = level.gates.indexOf(e.gate); wire.push({ at, say: (now) => race.gate(id, { index, t }, now) }); }
    if (step % 6 === 0) { const snap = { id, t: at, flags: 0, position: run.flight.position.clone(), velocity: run.flight.velocity.clone(), yaw: 0, s: run.s, flow: 0, left: zero, right: zero }; wire.push({ at, say: (now) => race.move(id, snap, now) }); }
    hear(at);
  }
  const { time } = run;
  wire.push({ at: time * 1000, say: (now) => race.finish(id, { t: time }, now) });
  hear(time * 1000 + 500);
  const got = race.entries.get(id);
  assert.ok(top > 140, `the shaft is meant to be the fastest place in the game, not ${top.toFixed(0)} m/s`);
  assert.equal(got.gates, level.gates.length - 1, 'a ring was refused');
  assert.ok(Math.abs(got.time - time) < 0.1, `finished in ${time.toFixed(2)} s, the server wrote ${got.time} s down`);
});

test('relics are not hidden by gates', () => {
  for (const r of level.relics) for (const g of level.gates) assert.ok(Math.abs(r.s - g.s) >= 25, `relic at ${r.s} m sits on the gate at ${g.s} m`);
});
