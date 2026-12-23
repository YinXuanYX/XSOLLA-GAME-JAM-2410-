import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, PerspectiveCamera, Sphere, Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer, onBeat } from '../src/race/Racer.js';
import { resolveQuality } from '../src/render/quality.js';
import { COURSES, COURSE_LIST, RACE_LIST } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { Decor } from '../src/world/maps/candy/decor.js';
import { King } from '../src/world/maps/candy/king.js';
import { Life } from '../src/world/maps/candy/life.js';
import { ARM, EVERY, HAND, SHOULDER, SWING, WIND, armAt, makePose } from '../src/world/maps/candy/slap.js';
import '../src/world/maps/looks.js';
import { readBakes } from '../tools/bakes.mjs';

const bakes = readBakes(), level = new Level(COURSES[11], bakes[11]), { course, track, solids } = level, [plan] = level.slaps;
const down = new Vector3(0, -1, 0), hit = { point: new Vector3(), normal: new Vector3() };
const idle = () => ({ yaw: 0, moveX: 0, moveZ: 0, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3(0, 0, -1) });

test('Frosting Falls is open to solo flights, votes, cups and bots', () => {
  assert.deepEqual([course.id, course.name, course.biome, course.race, course.endless], [11, 'Frosting Falls', 'candy', true, false]);
  assert.ok(COURSE_LIST.includes(course) && RACE_LIST.includes(course));
  assert.ok(track.length > 3100 && track.length < 3500, `${track.length.toFixed(0)} m`);
});

test('the way only ever leads forward and never comes near itself again', () => {
  const at = [];
  for (let s = 0; s <= track.length; s += 10) { assert.ok(track.tangent(s, new Vector3()).z < -0.35, `turns back at ${s}`); at.push(track.at(s, new Vector3()).clone()); }
  for (let i = 0; i < at.length; i++) for (let j = i + 30; j < at.length; j++) assert.ok(at[i].distanceTo(at[j]) > 150, `${i * 10} m and ${j * 10} m lie side by side`);
});

test('lanterns take turns, hang in the open and can be seen from the line', () => {
  level.lanterns.forEach((l, i, all) => {
    if (i) assert.notEqual(l.side, all[i - 1].side, `two ${l.side} lanterns in a row at ${l.s}`);
    assert.ok(solids.nearest(l.home, 4) >= 4, `lantern at ${l.s} is ${solids.nearest(l.home, 4).toFixed(1)} m from something`);
    if (l.s > 60) assert.equal(solids.blocked(level.flown(l.s - 45, new Vector3()), l.home, 4), false, `lantern at ${l.s} is hidden`);
  });
});

test('eight racers stand on a flat, empty deck', () => {
  for (let slot = 0; slot < 8; slot++) {
    const p = level.gridAt(slot), floor = solids.raycast(p, down, 8, hit);
    assert.ok(floor && Math.abs(p.y - 1 - hit.point.y) < 0.25, `slot ${slot} stands ${floor ? (p.y - 1 - hit.point.y).toFixed(2) : 'nowhere'}`);
    p.y += 1.5;
    assert.equal(solids.nearest(p, 2.2), Infinity, `something is in the way of slot ${slot}`);
  }
});

test('relics keep clear of rings and walls, and the podium has room', () => {
  assert.equal(course.relics.length, 8);
  for (const { s, position } of level.relics) {
    for (const g of level.gates) assert.ok(Math.abs(g.s - s) >= 25, `relics at ${s} sit on the ring at ${g.s}`);
    assert.equal(solids.nearest(position, 4), Infinity, `relic at ${s} is in a wall`);
  }
  const forward = track.tangent(track.length, new Vector3()).setY(0).normalize(), stage = track.place(track.length, 0, 3).clone().addScaledVector(forward, 46);
  assert.equal(solids.nearest(stage, 14), Infinity, 'something stands where the podium appears');
});

test('the whole flown line is open, through the grove, up the cake and past the King', () => {
  for (let s = 45; s < track.length - 10; s += 5) { const p = level.flown(s, new Vector3()); assert.equal(solids.nearest(p, 4.5), Infinity, `the line passes ${solids.nearest(p, 4.5).toFixed(1)} m from something at ${s}`); }
});

test('there is always something to ride, in the same place for everybody, and nothing in its way', () => {
  const kinds = level.rides.map((r) => r.kind), mine = new Racer(level, { slot: 0 }), yours = new Racer(level, { slot: 7 }), away = kinds.map(() => 0);
  assert.deepEqual(kinds, ['sleigh', 'dragon', 'express']);
  // One of them gets to a moment step by step, the other jumps straight to it.
  for (let t = 0; t < 40; t += 0.1) {
    mine.time = t; mine.carry();
    if (Math.round(t * 10) % 7 === 0) { yours.time = t; yours.carry(); yours.rides.forEach((r, i) => assert.ok(r.position.equals(mine.rides[i].position) && r.velocity.equals(mine.rides[i].velocity) && r.out === mine.rides[i].out)); }
    mine.rides.forEach((r, i) => { away[i] += r.out ? 0.1 : 0; });
  }
  away.forEach((gap, i) => assert.ok(gap < 6, `no ${kinds[i]} for ${gap.toFixed(1)} of 40 s`));
  for (const { from, to, r, u, speed, every, kind } of level.rides) {
    assert.ok(every * speed >= to - from, `${kind} jumps back while someone may be hooked`);
    for (let s = from; s <= to; s += 6) assert.equal(solids.nearest(track.place(s, r, u, new Vector3()), 7), Infinity, `${kind} hits something at ${s}`);
  }
});

test('a hook on something that passes pulls you ahead', () => {
  const run = new Racer(level, { solo: true }), input = idle(), [ride] = run.rides;
  run.state = 'running';
  for (run.time = 0; ride.out || ride.s < 400; run.time += FLIGHT.STEP) run.carry();
  run.flight.reset(ride.position.clone().addScaledVector(track.tangent(ride.s, new Vector3()), -34).setY(ride.position.y - 12), track.tangent(ride.s, new Vector3()).multiplyScalar(60));
  run.s = track.project(run.flight.position, ride.s);
  const from = run.flight.velocity.length();
  let towed = 0;
  for (let i = 0; i < 90; i++) { input.eye.copy(run.flight.position); input.aim.copy(ride.position).sub(input.eye).normalize(); input.left = true; run.step(FLIGHT.STEP, input); towed += run.tow.left?.rival === ride ? 1 : 0; }
  assert.ok(towed > 30, `held on for ${towed} steps`);
  assert.ok(run.flight.velocity.length() > from + 8, `from ${from.toFixed(0)} to ${run.flight.velocity.length().toFixed(0)} m/s`);
});

test('pads throw you into open air, and soda blows and rests', () => {
  const kinds = new Set(level.pads.map((p) => p.kind));
  assert.deepEqual([...kinds].sort(), ['donut', 'fizz', 'mallow']);
  for (const pad of level.pads) {
    const at = (y) => pad.position.clone().setY(pad.position.y + y), heights = pad.kind === 'fizz' ? [18, 34, 50] : pad.kind === 'mallow' ? [6, 14] : [0];
    for (const y of heights) assert.equal(solids.nearest(at(y), 4), Infinity, `the ${pad.kind} at ${pad.s} is walled in ${y} m up`);
    if (pad.kind !== 'fizz') { assert.equal(pad.beat, undefined); continue; }
    let on = 0;
    for (let t = 0; t < 60; t += 0.1) on += onBeat(pad.beat, t);
    assert.ok(on > 200 && on < 420, `the soda at ${pad.s} blows ${on / 10} of 60 s`);
  }
});

// ---- King Crumble ----

// Where the middle of the hand crosses the middle of the way, and when.
function crossing(back) {
  const pose = makePose();
  let best = null;
  for (let t = 0; t < EVERY; t += 0.002) {
    armAt(t, pose);
    if (!pose.live || pose.back !== back) continue;
    const s = track.project(pose.palm, 2090, 90, 90), off = Math.abs(pose.palm.x - track.at(s, new Vector3()).x);
    if (!best || off < best.off) best = { off, time: t, palm: pose.palm.clone(), way: Math.sign(pose.speed), index: pose.index };
  }
  return best;
}
const FORE = crossing(false), BACK = crossing(true), starts = ({ index }) => index * (EVERY / 2);

// Keeps somebody hanging at `p` from one race time to another and writes down all that happens to them.
function hang(p, from, to, { ward = 0, flow = 0.8 } = {}) {
  const run = new Racer(level, { solo: true }), heard = [], spot = p.clone();
  run.state = 'running'; run.time = from; run.ward = ward; run.s = track.project(spot, 2090, 90, 90);
  while (run.time < to) {
    run.flight.reset(spot.clone(), new Vector3());
    run.flow = flow;
    run.step(FLIGHT.STEP, idle());
    for (const e of run.drain()) heard.push({ ...e, time: run.time, velocity: run.flight.velocity.clone(), jam: run.jam, flow: run.flow });
  }
  return { run, heard, of: (type) => heard.filter((e) => e.type === type) };
}
const above = (p, y) => p.clone().setY(p.y + y);

test('his palm and the back of his hand both sweep the middle of the way, one low and one high', () => {
  assert.ok(FORE.off < 1 && BACK.off < 1, `${FORE.off.toFixed(1)} and ${BACK.off.toFixed(1)} m beside the line`);
  assert.ok(BACK.palm.y > FORE.palm.y + 15, `palm at ${FORE.palm.y.toFixed(0)} m, backhand at ${BACK.palm.y.toFixed(0)} m`);
  for (const { palm } of [FORE, BACK]) { const s = track.project(palm, 2090, 90, 90); assert.ok(s > plan.from && s < plan.to); }
});

for (const [name, stroke] of [['forehand', FORE], ['backhand', BACK]]) test(`the ${name} throws you the way the hand goes, once, and costs you hooks and Flow`, () => {
  const start = starts(stroke), { heard, of } = hang(stroke.palm, start, start + EVERY / 2), hits = of('slap');
  assert.equal(hits.length, 1, heard.map((e) => e.type).join());
  const [{ time, velocity: v, jam, flow, back, position }] = hits, before = makePose(), after = makePose();
  assert.equal(back, name === 'backhand');
  assert.ok(position.distanceTo(stroke.palm) < 1);
  assert.ok(Math.abs(time - stroke.time) < 0.2, `hit at ${time.toFixed(2)}, the hand is there at ${stroke.time.toFixed(2)}`);
  armAt(time - 0.01, before); armAt(time + 0.01, after);
  const way = after.palm.sub(before.palm).setY(0).normalize(), side = v.clone().setY(0);
  assert.ok(side.length() >= 40, `${side.length().toFixed(0)} m/s sideways`);
  assert.ok(side.normalize().dot(way) > 0.9, 'thrown against the hand');
  assert.ok(v.y > 10, `${v.y.toFixed(0)} m/s up`);
  assert.ok(jam > 0.5, 'the hooks still work');
  assert.ok(flow > 0.3 && flow < 0.45, `${flow.toFixed(2)} of 0.8 Flow left`);
});

test('nobody is touched while he winds up, while he rests, over his palm, under his backhand or out of his reach', () => {
  const room = HAND.wide + 1.4, none = (p, from, to, what) => assert.equal(hang(p, from, to).of('slap').length, 0, what);
  for (const stroke of [FORE, BACK]) {
    const start = starts(stroke), away = stroke.palm.clone().sub(SHOULDER).setY(0).normalize();
    none(stroke.palm, start, start + WIND, 'hit during the wind-up');
    none(stroke.palm, start + WIND + SWING, start + EVERY / 2, 'hit while he rests');
    none(stroke.palm.clone().addScaledVector(away, HAND.long + 4), start, start + EVERY / 2, 'hit from beyond his fingertips');
  }
  none(above(FORE.palm, room + 1.5), starts(FORE), starts(FORE) + EVERY / 2, 'hit over the palm');
  none(above(BACK.palm, -room - 1.5), starts(BACK), starts(BACK) + EVERY / 2, 'hit under the backhand');
});

test('one swing is one hit, a ward takes the first and is spent, and a near miss counts as dodged', () => {
  // Low enough for the palm and high enough for the back of the hand: three rounds are six swings.
  const both = above(FORE.palm, 11), start = starts(FORE);
  const { of } = hang(both, start, start + 3 * EVERY - 0.02);
  assert.equal(of('slap').length, 6, 'not one hit for each swing');
  assert.equal(of('windup').length, 6); assert.equal(of('swing').length, 6); assert.equal(of('giant').length, 1);
  const warded = hang(FORE.palm, start, start + EVERY + EVERY / 2, { ward: 60 });
  assert.equal(warded.of('braced').length, 1);
  assert.equal(warded.heard.filter((e) => ['braced', 'slap'].includes(e.type)).map((e) => e.type)[0], 'braced');
  assert.equal(warded.run.ward, 0);
  assert.ok(warded.of('slap').length >= 1, 'a spent ward still protects');
  const close = hang(above(FORE.palm, HAND.wide + 5), start, start + EVERY / 2), [dodge] = close.of('dodge');
  assert.ok(dodge && dodge.strength > 0.3 && dodge.strength <= 1 && !close.of('slap').length, 'no reward for a near miss');
  assert.ok(dodge.flow > 0.8, 'a dodge earns Flow');
  assert.equal(hang(above(FORE.palm, 60), start, start + EVERY / 2).of('dodge').length, 0, 'nobody dodges from far away');
});

test('everybody sees the same arm, it never jumps, and its bones keep their length', () => {
  const pose = makePose(), other = makePose(), last = { palm: null, elbow: null, wrist: null };
  let high = 0, low = Infinity;
  for (let t = 0; t < EVERY * 2; t += 1 / 240) {
    armAt(t, pose);
    armAt(t + 31.7, other); armAt(t, other);
    assert.deepEqual(other, pose, `a different arm at ${t.toFixed(2)}`);
    for (const key of Object.keys(last)) { if (last[key]) assert.ok(pose[key].distanceTo(last[key]) < 4, `the ${key} jumps ${pose[key].distanceTo(last[key]).toFixed(1)} m at ${t.toFixed(2)}`); last[key] = pose[key].clone(); }
    for (const [a, b, long] of [['shoulder', 'elbow', ARM.upper], ['elbow', 'wrist', ARM.fore], ['wrist', 'palm', ARM.wrist]]) assert.ok(Math.abs(pose[a].distanceTo(pose[b]) - long) < 0.05, `${a} to ${b} is ${pose[a].distanceTo(pose[b]).toFixed(2)} m at ${t.toFixed(2)}`);
    for (const axis of ['fingers', 'thumb', 'face']) assert.ok(Math.abs(pose[axis].length() - 1) < 1e-6);
    high = Math.max(high, pose.palm.y); low = Math.min(low, pose.palm.y);
  }
  armAt(0, pose); armAt(EVERY, other);
  assert.ok(pose.palm.distanceTo(other.palm) < 1e-6 && low < 50 && high > 60);
});

test('what you see is what hits you: the drawn hand fills the box of the rules', () => {
  const king = new King(level), run = new Racer(level, { solo: true }), camera = new PerspectiveCamera(65, 16 / 9, 0.3, 6000), pose = makePose(), v = new Vector3();
  run.state = 'running'; run.s = 2000;
  run.flight.position.copy(level.flown(2000, new Vector3()));
  camera.position.copy(run.flight.position); camera.updateMatrixWorld();
  for (const preset of ['high', 'low']) for (const stroke of [FORE, BACK]) {
    const quality = resolveQuality({ quality: preset }), span = { long: [0, 0], wide: [0, 0], deep: [0, 0] };
    run.time = run.clock = stroke.time;
    run.carry();
    king.setQuality(quality);
    for (let i = 0; i < 2; i++) king.update(1 / 60, stroke.time, run, camera, { quality, linear: null, a: { texture: null }, sun: null, renderer: null });
    king.root.updateMatrixWorld(true);
    armAt(stroke.time, pose);
    let near = 0, out = 0;
    king.root.traverse((o) => {
      if (!o.isMesh || !o.visible || o.isInstancedMesh) return;
      o.skeleton?.update();
      for (let i = 0; i < o.geometry.attributes.position.count; i++) {
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld).sub(pose.palm);
        const x = v.dot(pose.fingers), y = v.dot(pose.thumb), z = v.dot(pose.face);
        // From the wrist on it is hand. The cuff and the arm behind it belong to the forearm.
        if (x < -ARM.wrist + 5 || x > 40 || Math.abs(y) > 34 || Math.abs(z) > 24) continue;
        near++;
        for (const [key, at] of [['long', x], ['wide', y], ['deep', z]]) { span[key][0] = Math.min(span[key][0], at); span[key][1] = Math.max(span[key][1], at); }
        if (Math.abs(x) > HAND.long + 4 || Math.abs(y) > HAND.wide + 4 || Math.abs(z) > HAND.deep + 4) out++;
      }
    });
    const what = `${preset}, ${stroke === FORE ? 'palm' : 'backhand'}: ${JSON.stringify(span, (_, n) => (typeof n === 'number' ? Math.round(n) : n))}`;
    assert.ok(near > 40, `no hand where the rules have one, ${what}`);
    assert.ok(out < near * 0.03, `${out} of ${near} corners stick out, ${what}`);
    assert.ok(span.long[1] > HAND.long * 0.75 && span.wide[1] - span.wide[0] > HAND.wide * 1.5, `the hand is too small, ${what}`);
  }
  king.dispose();
});

test('whoever is slapped gets home, whatever their skill, and nobody falls for it', () => {
  let slapped = 0;
  for (const skill of [1, 0.7, 0.4, 0.1]) for (let i = 0; i < 8; i++) {
    // They come in at every beat of his, so that some of them always meet the hand.
    const run = new Racer(level, { slot: i }), pilot = new Pilot(run, { skill, seed: i * 97 + 5 }), s = 1800;
    run.begin();
    run.state = 'running'; run.time = 26 + (i * EVERY) / 8; run.s = s; run.nextGate = level.gates.findIndex((g) => g.s > s);
    run.flight.reset(level.flown(s, new Vector3()), track.tangent(s, new Vector3()).multiplyScalar(56));
    const from = run.time;
    let last = -99, times = 0;
    while (run.state !== 'finished' && run.time < from + 90) {
      run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
      for (const e of run.drain()) {
        if (e.type === 'slap') { last = run.time; times++; }
        if (e.type === 'die') assert.ok(run.time - last > 5, `skill ${skill}, start ${i}: falls ${(run.time - last).toFixed(1)} s after a slap, at ${run.s.toFixed(0)} m`);
      }
    }
    assert.equal(run.state, 'finished', `skill ${skill}, start ${i} is lost at ${run.s.toFixed(0)} m`);
    assert.ok(times < 4, `skill ${skill}, start ${i} is slapped ${times} times`);
    slapped += times > 0;
  }
  assert.ok(slapped >= 6, `only ${slapped} of 32 met the King's hand`);
});

test('the other courses have no giant, and one who is out of reach changes nothing', () => {
  for (const { id } of COURSE_LIST) if (id !== course.id) assert.deepEqual(COURSES[id].slaps ?? [], [], `course ${id}`);
  const canyon = new Level(COURSES[9], bakes[9]), fly = (slaps) => {
    const there = Object.create(canyon, { slaps: { value: slaps } }), run = new Racer(there, { slot: 3 }), pilot = new Pilot(run, { skill: 0.6, seed: 41 });
    for (let i = 0; i < 120; i++) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    run.begin();
    while (run.time < 30) run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    return [run.s, run.flow, ...run.flight.position.toArray()];
  };
  assert.deepEqual(canyon.slaps, []);
  assert.deepEqual(fly([{ ...plan, from: 1e6, to: 1e6 + 1 }]), fly([]));
});

test('spectators and drifting sweets leave the course and signs clear on both presets', () => {
  const life = new Life(level), camera = new PerspectiveCamera(120, 16 / 9, 0.3, 5000), matrix = new Matrix4(), ball = new Sphere();
  const keep = [
    ...level.lanterns.map((l) => [l.home, 8]),
    ...level.gates.map((g) => [g.position, g.radius + 4]),
    ...level.waymarks.map((w) => [w.position, 17 * w.scale]),
  ];
  for (let s = 0; s < track.length; s += 10) keep.push([level.flown(s, new Vector3()), 15], [track.at(s, new Vector3()), 15]);
  for (const preset of ['low', 'high', 'ultraLow']) {
    const quality = resolveQuality({ quality: preset }), seen = new Set();
    life.setQuality(quality);
    assert.equal(life.root.children.length, quality.light ? 2 : 3);
    for (const s of [30, 575, 1040, 1700, 1880, 2300, 2760, 3140]) {
      camera.position.copy(track.place(s, 0, 6));
      camera.lookAt(track.place(s + 80, 0, 6));
      camera.updateMatrixWorld();
      for (const time of [0, FORE.time, BACK.time, 13, 24]) {
        life.update(1 / 60, time, { time, slaps: level.slaps }, camera, { quality });
        for (const mesh of life.root.children) {
          assert.ok(mesh.isInstancedMesh && mesh.count <= mesh.instanceMatrix.count);
          for (let i = 0; i < mesh.count; i++) {
            seen.add(mesh);
            mesh.getMatrixAt(i, matrix);
            ball.copy(mesh.geometry.boundingSphere).applyMatrix4(matrix);
            for (const [p, gap] of keep) {
              if (Math.abs(p.z - ball.center.z) > ball.radius + gap) continue;
              assert.ok(ball.distanceToPoint(p) >= gap, `${preset} at ${s} m, ${time} s`);
            }
          }
        }
      }
    }
    assert.equal(seen.size, life.root.children.length);
  }
  life.dispose();
  assert.equal(life.root.children.length, 0);
});

test('on Low the whole kingdom with everything that moves fits a phone', () => {
  const decor = new Decor(level), count = (...roots) => {
    let triangles = 0, draws = 0;
    for (const root of roots) root.traverse((o) => {
      const g = o.geometry;
      if (!g) return;
      draws++;
      if (o.isPoints) return;
      // An instanced geometry without a count of its own draws as many as its attributes hold.
      const each = Object.values(g.attributes).filter((a) => a.isInstancedBufferAttribute || a.data?.isInstancedInterleavedBuffer).map((a) => a.count);
      const copies = o.isInstancedMesh ? o.instanceMatrix.count : each.length ? Math.min(g.instanceCount ?? Infinity, ...each) : 1;
      triangles += ((g.index?.count ?? g.attributes.position.count) / 3) * copies;
    });
    return { triangles: Math.round(triangles), draws };
  };
  decor.setQuality(resolveQuality({ quality: 'low' }));
  // As if the cake were made of glass and you looked at all of it at once.
  const still = count(decor.map.root), all = count(decor.root, decor.fx);
  assert.ok(still.triangles < 230000, `the world has ${still.triangles} triangles`);
  assert.ok(all.triangles < 280000, `everything has ${all.triangles} triangles`);
  assert.ok(all.draws <= 45, `${all.draws} draws`);
  decor.setQuality(resolveQuality({ quality: 'ultraLow' }));
  assert.ok(count(decor.root, decor.fx).triangles <= all.triangles);
  decor.dispose();
});
test('the village sees one distant copy of each landmark and the racer gets its individual pieces up close', () => {
  const decor = new Decor(level), camera = new PerspectiveCamera(65, 16 / 9, 0.3, 6000);
  const look = (preset, s) => {
    const quality = resolveQuality({ quality: preset });
    decor.setQuality(quality);
    camera.position.copy(track.place(s, 0, 6));
    camera.lookAt(track.place(s + 80, 0, 6));
    decor.map.update(camera, { quality: { ...quality, shadow: 0 } });
    return decor.map.stretches.filter(({ distant }) => distant);
  };
  try {
    const landmarks = look('high', 700);
    assert.equal(landmarks.length, 3);
    for (const { group, batches, distant } of landmarks) {
      assert.ok(distant.visible && !batches.root.visible);
      assert.equal(distant.geometry.index.count, group.reduce((n, { prefab }) => n + prefab.far[0].index.count, 0));
      look('high', track.project(group[0].item.sphere.center, 0, 0, track.length));
      assert.ok(!distant.visible && batches.root.visible);
      look('high', 700);
    }
    for (const { distant, batches } of look('medium', 700)) assert.ok(!distant.visible && batches.root.visible);
    decor.map.reveal();
    for (const { distant } of look('high', 700)) assert.ok(distant.visible && distant.geometry.drawRange.count > 0);
  } finally { decor.dispose(); }
});
