import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot, eyeFor } from '../src/game/pilot.js';
import { Racer, onBeat } from '../src/race/Racer.js';
import { registerPrefab } from '../src/world/prefabs.js';
import { COURSES, COURSE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';

const course = {
  id: 9, name: 'Test', biome: 'dawn', endless: false, props: [['plateau', 0, 0, -4.4]], relics: [250],
  path: [[0, 3, 0], [0, 10, -100], [0, 10, -200], [0, 10, -300], [0, 10, -400], [0, 10, -500], [0, 10, -600]],
  lanterns: [60, 130, 200, 270, 340, 410, 480].map((s, i) => ({ s, side: i % 2 ? 'right' : 'left' })),
  gates: [{ s: 170 }, { s: 420 }, { s: -14, finish: true, radius: 20 }],
};
const level = new Level(course);
const idle = () => ({ yaw: 0, moveX: 0, moveZ: 0, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3(0, 0, -1) });
const rivalAt = (x, y, z) => ({ id: 3, position: new Vector3(x, y, z), velocity: new Vector3(), s: 0, out: false });

function lookAt(run, input, target) {
  const p = run.flight.position;
  let yaw = 0, pitch = 0;
  for (let i = 0; i < 4; i++) {
    eyeFor(p, yaw, pitch, input.eye, input.aim);
    const d = target.clone().sub(input.eye);
    yaw = Math.atan2(-d.x, -d.z);
    pitch = Math.atan2(d.y, Math.hypot(d.x, d.z));
  }
  input.yaw = yaw;
  eyeFor(p, yaw, pitch, input.eye, input.aim);
}
const steps = (run, input, n) => { const seen = []; for (let i = 0; i < n; i++) { run.step(FLIGHT.STEP, input); seen.push(...run.drain()); input.item = input.burst = false; } return seen; };
const flying = (rivals = []) => {
  const run = new Racer(level, { rivals });
  run.begin();
  run.drain();
  run.flight.reset(new Vector3(0, 14, -90), new Vector3(0, 0, -60));
  run.s = 90;
  return run;
};

test('solo, player and bot flights shed more momentum underwater and recover air drag on exit', () => {
  const submerged = new Level({ ...course, props: [], waterline: 0 });
  const dry = new Level({ ...course, props: [] });
  for (const options of [{ solo: true }, { human: true }, { human: false }]) {
    const run = new Racer(submerged, options), reference = new Racer(dry, options);
    for (const r of [run, reference]) {
      r.begin();
      r.flight.reset(new Vector3(0, -6, -50), new Vector3(0, 28, -40));
    }
    const input = idle();
    let crossed = false;
    for (let i = 0; i < 90; i++) {
      const before = run.flight.velocity.z, air = reference.flight.velocity.z;
      const y = run.flight.position.y;
      run.step(FLIGHT.STEP, input);
      reference.step(FLIGHT.STEP, input);
      const retained = run.flight.velocity.z / before, normal = reference.flight.velocity.z / air;
      if (y < 0) assert.ok(retained < normal);
      else {
        crossed = true;
        assert.ok(Math.abs(retained - normal) < 1e-12);
      }
    }
    assert.ok(crossed);
  }
});

test('eight racers stand apart on the grid and nobody moves before the signal', () => {
  const spots = Array.from({ length: 8 }, (_, slot) => {
    const run = new Racer(level, { slot }), input = idle();
    lookAt(run, input, level.lanterns[0].home);
    Object.assign(input, { left: true, moveZ: 1 });
    steps(run, input, 240);
    assert.equal(run.state, 'grid');
    assert.ok(Math.hypot(run.flight.position.x - run.grid.x, run.flight.position.z - run.grid.z) < 0.6, `slot ${slot} drifted`);
    return run.flight.position.clone();
  });
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => assert.ok(a.distanceTo(b) > 4)));
});

test('a hook on the signal is a perfect start, a lazy one is not', () => {
  const launch = (wait) => {
    const run = new Racer(level), input = idle();
    steps(run, input, 120);
    run.begin();
    steps(run, input, Math.round(wait / FLIGHT.STEP));
    lookAt(run, input, level.lanterns[0].home);
    input.left = true;
    const events = steps(run, input, 40).map((e) => e.type);
    assert.ok(events.includes('hook'));
    return { perfect: events.includes('launch'), speed: run.flight.speed };
  };
  const quick = launch(0.05), slow = launch(0.8);
  assert.equal(quick.perfect, true);
  assert.equal(slow.perfect, false);
  assert.ok(quick.speed > slow.speed + 10);
});

test('hooking a rival pulls you in, slings you past, and then rests', () => {
  const rival = rivalAt(0, 14, -160), run = flying([rival]), input = idle();
  lookAt(run, input, rival.position);
  input.left = true;
  const seen = [];
  for (let i = 0; i < 300 && !seen.some((e) => e.type === 'slingshot'); i++) {
    rival.position.z -= 40 * FLIGHT.STEP;
    seen.push(...steps(run, input, 1));
  }
  assert.ok(seen.some((e) => e.type === 'tow' && e.rival === 3));
  assert.ok(seen.some((e) => e.type === 'slingshot'));
  assert.equal(run.flight.hooks.left.active, false);
  run.flight.reset(new Vector3(0, 14, rival.position.z + 50), new Vector3(0, 0, -50));
  lookAt(run, input, rival.position);
  run.aimAt(input.eye, input.aim);
  assert.notEqual(run.targets.left.kind, 'rival', 'the same rival cannot be hooked again at once');
});

test('a bolt cuts the hooks for a moment, and a ward stops it', () => {
  const run = flying(), input = idle();
  lookAt(run, input, level.lanterns[1].home);
  input.right = true;
  steps(run, input, 10);
  assert.equal(run.flight.hooks.right.active, true);
  assert.equal(run.strike('bolt', 2), true);
  steps(run, input, 30);
  assert.equal(run.flight.hooks.right.active, false);
  const warded = flying();
  warded.item = 'ward';
  steps(warded, { ...idle(), item: true }, 2);
  assert.equal(warded.strike('bolt', 2), false);
  assert.equal(warded.strike('bolt', 2), true, 'a ward holds once');
});

test('a relic fills the empty slot once and Gale makes you faster', () => {
  const run = flying(), input = idle(), relic = level.relics[1];
  run.flight.reset(relic.position.clone().add(new Vector3(0, 0, 4)), new Vector3(0, 0, -60));
  run.s = relic.s - 4;
  assert.ok(steps(run, input, 4).some((e) => e.type === 'relic'));
  assert.equal(run.item, 'rolling');
  run.give('gale');
  input.item = true;
  run.flight.reset(new Vector3(0, 60, -120), new Vector3(0, 0, -60));
  steps(run, input, 120);
  assert.ok(run.flight.speed > 80, `${run.flight.speed}`);
  assert.equal(run.item, null);
});

test('with power-ups off a racer flies right through a relic', () => {
  const run = new Racer(level, { items: false }), relic = level.relics[1];
  run.begin();
  run.flight.reset(relic.position.clone().add(new Vector3(0, 0, 4)), new Vector3(0, 0, -60));
  run.s = relic.s - 4;
  assert.ok(!steps(run, idle(), 4).some((e) => e.type === 'relic'));
  assert.equal(run.item, null);
});

test('flying in a wake builds Flow without touching speed', () => {
  const rival = rivalAt(0, 14, -120), run = flying([rival]), alone = flying();
  for (let i = 0; i < 120; i++) {
    rival.position.copy(run.flight.position).addScaledVector(run.flight.velocity, 25 / run.flight.speed);
    run.step(FLIGHT.STEP, idle());
    alone.step(FLIGHT.STEP, idle());
  }
  assert.ok(run.flow > alone.flow + 0.02);
  assert.ok(Math.abs(run.flight.speed - alone.flight.speed) < 1e-9);
});

test('the bot flies a race from the back row to the finish', () => {
  const run = new Racer(level, { slot: 7 }), pilot = new Pilot(run, { skill: 0.8 });
  steps(run, idle(), 60);
  run.begin();
  for (let i = 0; i < 120 * 40 && run.state !== 'finished'; i++) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
  assert.equal(run.state, 'finished');
});

const toy = (over) => new Level({ ...course, ...over });
const fresh = (over, z = -90, y = 14) => {
  const run = new Racer(toy(over));
  run.begin();
  run.drain();
  run.flight.reset(new Vector3(0, y, z), new Vector3(0, 0, -60));
  run.s = -z;
  return run;
};

test('a ride is in the same place for everyone at the same race time, and hooking it throws you ahead', () => {
  const rides = [{ from: 60, to: 420, u: 6, speed: 45, every: 12 }];
  const run = fresh({ rides }), other = fresh({ rides }), input = idle();
  run.time = other.time = 3 * 12 + 1.5;
  steps(run, idle(), 1);
  steps(other, idle(), 1);
  assert.ok(run.rides[0].position.distanceTo(other.rides[0].position) < 1e-6);
  assert.ok(Math.abs(run.rides[0].s - (60 + 45 * run.time % (45 * 12))) < 1);
  lookAt(run, input, run.rides[0].position);
  input.left = true;
  const seen = [];
  for (let i = 0; i < 300 && !seen.some((e) => e.type === 'slingshot'); i++) seen.push(...steps(run, input, 1));
  assert.ok(seen.some((e) => e.type === 'slingshot'));
  assert.ok(run.flight.speed > 80, `${run.flight.speed}`);
});

test('a geyser throws you up only while it blows', () => {
  const pads = [{ s: 120, radius: 12, kick: 5, lift: 40, column: 60, u: -20, beat: { every: 6, on: 2 } }];
  const through = (time) => { const run = fresh({ pads }, -100); run.time = time; const seen = steps(run, idle(), 60); return { hit: seen.some((e) => e.type === 'pad'), rise: run.flight.velocity.y }; };
  const on = through(6.2), off = through(9);
  assert.equal(on.hit, true);
  assert.equal(off.hit, false);
  assert.ok(on.rise > 20 && off.rise < 0);
});

test('skimming the floor fills Flow, flying high does not', () => {
  const skim = { y: 0, high: 12 };
  const low = fresh({ skim }, -90, 11), high = fresh({ skim }, -90, 60);
  steps(low, idle(), 40);
  steps(high, idle(), 40);
  assert.ok(low.flow > high.flow + 0.02);
});

test('a wave carries whoever is on its face and nobody else', () => {
  const waves = [{ from: 0, to: 600, speed: 60, at: 10, high: 30, length: 60 }];
  const flown = (time, y) => { const run = fresh({ waves }, -120, y); run.time = time; const seen = steps(run, idle(), 90); return { surf: seen.some((e) => e.type === 'surf'), speed: Math.hypot(run.flight.velocity.x, run.flight.velocity.z) }; };
  const on = flown(11.5, 24), early = flown(4, 24), above = flown(11.5, 90);
  assert.deepEqual([on.surf, early.surf, above.surf], [true, false, false]);
  assert.ok(on.speed > early.speed + 8, `${on.speed} against ${early.speed}`);
});

test('a ride lets go above its floor instead of drowning you', () => {
  const rides = [{ from: 60, to: 420, u: -30, speed: 50, every: 60, floor: 5 }], run = fresh({ rides }, -90, 14), input = idle();
  run.time = 0.8;
  steps(run, idle(), 1);
  lookAt(run, input, run.rides[0].position);
  input.left = true;
  let low = Infinity, hooked = false;
  for (let i = 0; i < 120; i++) { steps(run, input, 1); hooked ||= Boolean(run.tow.left); if (hooked && !run.tow.left) break; low = Math.min(low, run.flight.position.y); }
  assert.ok(hooked, 'it was hooked at all');
  assert.equal(run.tow.left, null);
  assert.ok(low > 3, `dragged down to ${low}`);
});

test('where the route parts either ring counts', () => {
  const gates = [{ s: 170, also: [{ r: -40, u: 10, radius: 12 }] }, { s: 420 }, { s: -14, finish: true, radius: 20 }];
  const through = (x, y) => { const run = new Racer(toy({ gates })); run.begin(); run.drain(); run.flight.reset(new Vector3(x, y, -150), new Vector3(0, 0, -60)); run.s = 150; return steps(run, idle(), 60).find((e) => e.type === 'gate').hit; };
  assert.deepEqual([through(0, 12), through(-40, 22), through(40, 22)], [true, true, false]);
});

test('a beat can change once, late in the race', () => {
  const beat = { every: 4, on: 1, then: { from: 30, every: 2, on: 1 } };
  assert.deepEqual([0.5, 2.5, 30.5, 32.5, 31.5].map((t) => onBeat(beat, t)), [true, false, true, true, false]);
});

test('two maps cannot use one name for different rocks', () => {
  registerPrefab('test-rock', () => ({ a: 1 }));
  registerPrefab('test-rock', () => ({ a: 1 }));
  assert.throws(() => registerPrefab('test-rock', () => ({ a: 2 })), /test-rock/);
});

test('alone, a race map waits for the first hook and stands still after the finish', () => {
  const run = new Racer(level, { solo: true }), input = idle(), pilot = new Pilot(run, { skill: 0.9 });
  run.begin();
  steps(run, input, 120);
  assert.deepEqual([run.state, run.time], ['ready', 0]);
  assert.ok(run.grid.distanceTo(level.spawn) < 1e-6, 'it starts where every solo run starts');
  const seen = [];
  for (let i = 0; i < 120 * 40 && run.state !== 'finished'; i++) { run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP)); seen.push(...run.drain()); }
  assert.equal(run.state, 'finished');
  assert.ok(!seen.some((e) => e.type === 'launch'), 'a perfect start needs a signal');
  const end = run.flight.position.clone();
  steps(run, input, 240);
  assert.ok(run.flight.position.distanceTo(end) < 1e-6);
});

test('every course can be flown alone and has medals', () => {
  assert.deepEqual(COURSE_LIST.map((c) => c.id).sort(), Object.keys(COURSES).map(Number).sort());
  for (const { name, medals } of COURSE_LIST) assert.ok(medals.author && medals.bronze, `${name} has no medals`);
});
