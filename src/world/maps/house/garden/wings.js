import * as THREE from 'three';
import { made } from '../../../../core/made.js';
import { noise3, rng, smoothstep } from '../../../../core/noise.js';
import { S } from '../course.js';
import { GROUND, PERCH } from '../plan.js';
import { STRINGS, lineOf } from '../strings.js';
import { Swarm, bodies, films, traces } from './insects.js';
import { BRIDGE, HUT, LAWN, LOG, PICNIC, WATER, depthAt, landAt } from './plan.js';
import { FINCH, Flight, LONG, ROBIN, SPARROW, SWALLOW, TIT, bird, coats, feathered } from './plumage.js';
import { mouth } from './things.js';
import { trees } from './trees.js';

// Everything in the garden that flies, and what it does. Rides and seeds are where the race says they are. The rest is only
// there to be looked at and goes by the clock and by where you are. Nobody has to dodge a bird: they keep out of the way.
const TAU = Math.PI * 2, UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), NIL = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _r = new THREE.Quaternion(), _e = new THREE.Euler();
const clamp = THREE.MathUtils.clamp, ease = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };

// Flocks that go round and round, each on a closed way through the open air.
const ROUNDS = [
  { kind: TIT, n: 11, pace: 56, gap: 11, spread: 17, way: [[-205, 300, -3560], [-250, 330, -3790], [-430, 285, -3960], [-640, 240, -3985], [-850, 215, -3900], [-960, 235, -3700], [-930, 270, -3470], [-790, 300, -3300], [-560, 320, -3235], [-330, 310, -3350]] },
  { kind: SWALLOW, n: 9, pace: 82, gap: 19, spread: 20, way: [[-1235, WATER + 11, -4500], [-1165, WATER + 9, -4590], [-1065, WATER + 14, -4640], [-950, 30, -4600], [-850, 120, -4480], [-840, 210, -4300], [-960, 255, -4160], [-1120, 235, -4130], [-1235, 150, -4240], [-1262, 40, -4390]] },
  { kind: SPARROW, n: 8, pace: 50, gap: 10, spread: 13, way: [[-610, 140, -2310], [-590, 185, -2480], [-690, 215, -2640], [-850, 205, -2690], [-1030, 200, -2600], [-1150, 195, -2430], [-1170, 240, -2230], [-980, 290, -2165], [-740, 230, -2190]] },
];
// Flocks that come along with you: they sit in the flowers until you are close, fly beside you and turn away at the end.
const TRIPS = [
  { kind: FINCH, n: 11, from: S.grass + 40, to: S.log - 130, wide: [25, 62], high: [2, 40] },
  { kind: SWALLOW, n: 9, from: S.drop + 70, to: S.border - 110, wide: [27, 74], high: [-6, 44], over: { s: S.bridge, up: 84 } },
  { kind: TIT, n: 10, from: S.border - 30, to: S.border + 560, wide: [25, 56], high: [6, 46] },
];

const placed = (x, y, z, yaw, [a, b, c]) => new THREE.Vector3(x + a * Math.cos(yaw) + c * Math.sin(yaw), y + b, z - a * Math.sin(yaw) + c * Math.cos(yaw));
// Where birds sit: a place for the feet, which way they look and who it is.
function seats() {
  const out = [], sit = (at, yaw, kind) => out.push({ at, yaw, kind }), table = (at) => placed(PERCH.x, GROUND, PERCH.z, 0.12, at), roof = (d) => placed(HUT.x, HUT.y, HUT.z, Math.PI / 2 + HUT.yaw, [0, HUT.h + 7, d]);
  sit(table([-29, 98, 9]), 1.9, TIT); sit(table([14, 98, 22.6]), 0.4, ROBIN); sit(table([24, 143, 0]), -0.6, SPARROW);
  // A row of sparrows on the string of lights, close together.
  const wire = lineOf(STRINGS[2]); for (const [i, d] of [172, 163, 155, 141, 133].entries()) { wire.at(wire.length - d, _a); sit(_a.clone().setY(_a.y + 0.5), Math.PI / 2 + 0.25 * Math.sin(i * 2.7) + (i === 3 ? Math.PI : 0), SPARROW); }
  sit(roof(-26), 0.5, FINCH); sit(roof(-13), -0.4, FINCH); sit(roof(31), 2.4, TIT);
  for (const [t, side, yaw, kind] of [[0.40, 1, 0.3, ROBIN], [0.62, -1, 2.9, SWALLOW], [0.68, -1, 2.6, SWALLOW]]) sit(placed(BRIDGE.x, LAWN + 34 + BRIDGE.rise * Math.sin(Math.PI * t) ** 0.9, BRIDGE.z, BRIDGE.yaw, [(t - 0.5) * BRIDGE.long, 0, side * (BRIDGE.wide / 2 - 3)]), yaw + BRIDGE.yaw, kind);
  // Growing the whole oak for three birds would hold up the page.
  const { points: p, radii: r } = made('garden perch', () => { const { points, radii } = trees()[0].limbs[1]; return { points, radii }; }); for (const [i, t, kind] of [[1, 0.35, TIT], [1, 0.62, TIT], [2, 0.3, ROBIN]]) sit(p[i].clone().lerp(p[i + 1], t).add(_a.set(0, (r[i] + (r[i + 1] - r[i]) * t) * 0.97, 0)), 2.2 + i, kind);
  sit(new THREE.Vector3((LOG.from[0] + LOG.to[0]) / 2, LOG.y + 45, (LOG.from[1] + LOG.to[1]) / 2), 1.1, ROBIN);
  sit(placed(PICNIC.x, landAt(PICNIC.x, PICNIC.z) + 2.4, PICNIC.z, PICNIC.yaw, [-34, 0, 48]), 1.4, ROBIN);
  return out;
}

// A closed way, measured once. `d` may run on for ever.
function circuit(way) {
  const n = 240, points = new THREE.CatmullRomCurve3(way.map((p) => new THREE.Vector3(...p)), true, 'centripetal').getSpacedPoints(n), long = points.reduce((l, p, i) => (i ? l + p.distanceTo(points[i - 1]) : 0), 0);
  return (d, out) => { const f = ((((d / long) % 1) + 1) % 1) * n, i = Math.floor(f); return out.lerpVectors(points[i], points[Math.min(n, i + 1)], f - i); };
}

// Small birds beat their wings in short bursts and shut them in between, so that they bound along. `k` is how far one is
// through that. A swallow glides instead.
function burst(b, k, hard = 1) {
  if (b.kind === SWALLOW) { const on = smoothstep(0.0, 0.08, k) * smoothstep(0.44, 0.34, k); b.strong = 0.86 * on * hard; b.shut = 0.12 + 0.16 * (1 - on); b.rise = 0.10 + 0.05 * on; b.fan = 0.10; return; }
  const shut = smoothstep(0.73, 0.79, k) * smoothstep(1.0, 0.95, k); b.strong = 0.98 * (1 - shut) * hard; b.shut = shut; b.rise = 0.12 * (1 - shut); b.fan = 0.12;
}
const heave = (kind, k) => (kind === SWALLOW ? 1.2 * Math.sin(TAU * k) : 3.2 * Math.cos(TAU * (k - 0.72)));

// Turns a bird the way it is going and lets it lean into the bend. `b.place(h, out)` says where it is `h` seconds from now.
const LOOK = 0.07;
function steer(b, dt, lean = 1) {
  b.place(0, b.p); b.place(LOOK, _b); b.place(LOOK * 2, _c); _c.sub(_b); _b.sub(b.p);
  const near = Math.hypot(_b.x, _b.z), far = Math.hypot(_c.x, _c.z), turn = near > 0.01 && far > 0.01 ? Math.asin(clamp((_b.z * _c.x - _b.x * _c.z) / (near * far), -1, 1)) / LOOK : 0;
  if (_b.lengthSq() < 1e-6) return;
  b.lean = (b.lean ?? 0) + (clamp(turn * near / LOOK * 0.011, -1.15, 1.15) * lean - (b.lean ?? 0)) * (dt ? 1 - Math.exp(-dt * 7) : 1);
  b.q.setFromRotationMatrix(_m.lookAt(NIL, _b, UP)).multiply(_r.setFromAxisAngle(Z, b.lean));
  b.legs = 0; b.puff = 0; b.cord = 0; b.nod = 0; b.look = 0; b.cock = 0;
}
const BEATS = [58, 52, 58, 54, 34];   // how fast each kind beats its wings

export class Wings {
  // As mere `scenery` it leaves out what only a race on this map has rules for: rides, seeds in the way and the robin with its lantern.
  constructor(level, { scenery = false, slow = false } = {}) {
    this.level = level; this.root = new THREE.Group(); this.fx = new THREE.Group(); this.now = 0; this.at = 0; this.pace = 0; this.off = new THREE.Vector3(); this.raising = this.#raise(level, scenery); if (!slow) for (const step of this.raising) void step;
  }

  *#raise(level, scenery) {
    const r = rng(88), feather = this.feather = feathered(), body = this.body = bodies(), film = this.film = films(), trace = this.trace = traces();
    this.flights = { fine: new Flight('fine', 14, feather), plain: new Flight('plain', 30, feather), far: new Flight('far', 60, feather) };
    yield; this.swarms = { bee: new Swarm('bee', 18, body, { wings: film }), dragonfly: new Swarm('dragonfly', 9, body, { wings: film }), butterfly: new Swarm('butterfly', 30, body), key: new Swarm('key', 52, body, { trace }) };
    for (const f of Object.values(this.flights)) this.root.add(f.mesh);
    for (const s of Object.values(this.swarms)) { this.root.add(s.mesh); for (const m of s.extra) this.fx.add(m); }
    yield;
    this.rounds = ROUNDS.flatMap(({ kind, n, pace, gap, spread, way }, f) => {
      const at = circuit(way);
      return Array.from({ length: n }, (_, i) => {
        const b = bird(kind, LONG[kind] * r.range(0.94, 1.08), r()), back = i * gap + r.range(-4, 4), seed = r() * 90, rate = kind === SWALLOW ? 0.42 : r.range(1.25, 1.6), turn = r() * TAU, out_ = spread * (0.35 + 0.65 * Math.sqrt(r()));
        // Each has its place in the flock and drifts about in it.
        b.place = (h, out) => { const t = this.now + h, d = t * pace - back + 9 * noise3(seed, t * 0.23, 1.5), a = turn + t * 0.35 + 1.6 * noise3(seed, t * 0.19, 7.1); at(d, out); at(d + 6, _a).sub(out).normalize(); const side = Math.cos(a) * out_; out.x -= _a.z * side; out.z += _a.x * side; out.y += Math.sin(a) * out_ * 0.5 + heave(kind, this.#phase(rate, seed, h)); if (out.y < 30) out.y = Math.max(out.y, Math.max(WATER, landAt(out.x, out.z)) + 5); return out; };
        return Object.assign(b, { rate, seed, group: f });
      });
    });
    yield; this.trips = TRIPS.map((trip) => ({ ...trip, birds: Array.from({ length: trip.n }, (_, i) => this.#companion(trip, i, r)) }));
    yield; this.sitting = seats().map(({ at, yaw, kind }, i) => this.#sitter(at, yaw, kind, i, r));
    this.hero = Object.assign(bird(ROBIN, 21, 0.62), { rate: 1 }); this.free = Object.assign(bird(ROBIN, 21, 0.62), { rate: 1 }); this.loose = null; this.string = scenery ? -1 : STRINGS.findIndex((s) => s.bird);
    this.rides = scenery ? [] : level.rides.map((plan, i) => ({ plan, i })).filter(({ plan }) => plan.kind === 'bee' || plan.kind === 'dragonfly');
    this.pads = scenery ? [] : level.pads.map((pad, i) => ({ pad, i })).filter(({ pad }) => pad.kind === 'seed');
    yield; this.#scatter(level, r);
  }

  // Where one is between two bursts of its wings, 0 to 1.
  #phase(rate, seed, h = 0) { const k = (this.now + h) * rate + seed; return k - Math.floor(k); }

  // One that flies along. It has a perch by the way and a place beside you, never in front of what you have to see.
  #companion({ kind, from, to, wide, high, over }, i, r) {
    const { track } = this.level, b = bird(kind, LONG[kind] * r.range(0.94, 1.08), r()), side = i % 2 ? 1 : -1, s = from + 26 + i * 15 + r.range(-6, 6), off = side * r.range(20, 40), home = track.place(s, off, 0).clone(), seed = r() * 90, rate = kind === SWALLOW ? 0.5 : r.range(1.3, 1.7);
    const wet = depthAt(home.x, home.z) > -4; home.y = wet || kind === SWALLOW ? track.at(s).y + 60 + r.range(0, 50) : landAt(home.x, home.z) + r.range(17, 32);
    const lead = -14 + 78 * ((i * 0.618) % 1), r0 = side * (wide[0] + (wide[1] - wide[0]) * r()), u0 = high[0] + (high[1] - high[0]) * r();
    Object.assign(b, { rate, seed, s, home, yaw: r() * TAU, join: 0, leave: 0, from, to });
    b.place = (h, out) => {
      const t = this.now + h, at = this.at + lead + this.pace * h, go = ease(b.join + h / 1.5), gone = b.leave + (b.leave ? h : 0), weave = 7 * noise3(seed, t * 0.55, 3.3), bob = 6 * noise3(seed, t * 0.48, 9.4);
      const near = track.right(Math.min(at, track.length), _a), hop = over ? over.up * Math.exp(-(((at - over.s) / 74) ** 2)) : 0;
      track.at(Math.min(at, track.length), out).add(this.off).addScaledVector(near, r0 + Math.sign(r0) * Math.abs(weave) + Math.sign(r0) * gone * gone * 24); out.y += u0 + bob + hop + gone * gone * 17 + heave(kind, this.#phase(rate, seed, h));
      // Nobody flies through the ground.
      out.y = Math.max(out.y, Math.max(WATER + 4, landAt(out.x, out.z) + 9));
      return go < 1 ? out.lerpVectors(home, out, go) : out;
    };
    return b;
  }

  #sitter(at, yaw, kind, i, r) {
    const b = bird(kind, LONG[kind] * r.range(0.96, 1.05), r()), { track } = this.level, s = track.project(at, track.length / 2, track.length, track.length), q = track.right(s), out_ = Math.sign((at.x - track.at(s).x) * q.x + (at.z - track.at(s).z) * q.z) || 1;
    // It flees up and away from the way through, and comes back in a long glide.
    const away = q.clone().multiplyScalar(out_ * 0.8).addScaledVector(track.tangent(s), r.range(-0.1, 0.7)).setY(0).normalize(), seed = r() * 90;
    Object.assign(b, { seat: at, yaw, seed, away, gone: null, rate: r.range(1.3, 1.6) });
    b.place = (h, out) => { const back = b.gone > BACK, t = back ? Math.max(0, b.gone + h - BACK) : b.gone + h, far = back ? 210 * (1 - ease(t / 2.4)) : 34 * t + 34 * t * t, high = back ? 90 * (1 - ease(t / 2.0)) : 30 * t + 9 * t * t; out.copy(at).addScaledVector(away, far); out.y += high + (back ? 0 : 0.5 * heave(kind, this.#phase(b.rate, seed, h)) * Math.min(1, t)); return out; };
    return b;
  }

  // Butterflies, small bees, dragonflies and drifting seeds, each round a place of its own.
  #scatter(level, r) {
    const { track } = level, beside = (s, off, high) => { const p = track.place(Math.min(s, track.length), off, 0, new THREE.Vector3()); p.y = Math.max(WATER, landAt(p.x, p.z)) + high; return p; }, side = (a, b) => (r() < 0.5 ? -1 : 1) * r.range(a, b);
    const one = (heart, wide, high, more) => ({ heart, wide, high, seed: r() * 90, tone: r(), lean: 0, ...more });
    this.butterflies = Array.from({ length: 28 }, (_, i) => one(i < 17 ? beside(S.grass + 60 + r() * 820, side(14, 70), r.range(30, 56)) : beside(S.border + r() * 600, side(16, 60), r.range(44, 90)), r.range(16, 34), 11, { kind: Math.floor(r() * 5), size: r.range(2.1, 2.9), rate: r.range(8, 12) }));
    this.bees = Array.from({ length: 13 }, (_, i) => { const m = i < 6 ? mouth(i) : null; return one(m ? new THREE.Vector3(m[0], m[1] + 14, m[2] - m[3] * 14) : beside(i < 10 ? S.border + 30 + r() * 560 : S.grass + 100 + r() * 700, side(18, 50), r.range(26, 44)), r.range(7, 14), 5, { size: r.range(2.5, 3.2) }); });
    this.darts = Array.from({ length: 6 }, (_, i) => one(beside(S.water + 60 + i * 95, side(26, 62), r.range(11, 26)), 46, 8, { size: r.range(6, 7.4), every: r.range(1.7, 2.6) }));
    const place = new THREE.Vector3();
    this.keys = Array.from({ length: 44 }, () => { const s = S.drop + 10 + r() * (S.water - S.drop - 10); track.place(s, side(12, 130), 0, place); return { x: place.x, z: place.z, top: place.y + r.range(20, 150), low: Math.max(WATER, landAt(place.x, place.z)), size: r.range(3.0, 4.2), pace: r.range(13, 19), seed: r() * 90, tone: r() }; });
  }

  setQuality(q) {
    this.light = Boolean(q.light); this.share = q.light ? (q.flat ? 0.25 : 0.45) : Math.min(1, 0.4 + 0.6 * q.groves);
    for (const m of [this.feather, this.body, this.film, this.trace]) if (Boolean(m.defines.LIGHT) !== this.light) { if (this.light) m.defines.LIGHT = 1; else delete m.defines.LIGHT; m.needsUpdate = true; }
    for (const s of Object.values(this.swarms)) s.plain(this.light);
    this.feather.uniforms.tCoat.value = coats(this.light ? 256 : 512);
  }

  // How many corners a bird gets depends on how close it is. What is behind you or a speck gets none.
  #put(b) {
    const { eye, way, flights } = this; _a.subVectors(b.p, eye); const far = _a.length(); if (far > 1500 || _a.dot(way) < -24) return;
    (far < 62 && !this.light ? flights.fine : far < (this.light ? 70 : 170) ? flights.plain : flights.far).write(b);
  }

  #flap(b, dt, fast = 1) { b.beat = (b.beat + dt * BEATS[b.kind] * fast) % TAU; }

  update(now, dt, run, camera) {
    const { track } = this.level, jump = Math.abs(now - this.now) > 1 || Math.abs(run.s - this.at) > 160; this.now = now; this.eye = camera.position; this.way = camera.getWorldDirection(this.way ??= new THREE.Vector3());
    // The flock follows you smoothly, whatever your ropes do.
    this.pace = jump ? run.flight.velocity.dot(track.tangent(run.s, _a)) : this.pace + (run.flight.velocity.dot(track.tangent(run.s, _a)) - this.pace) * (1 - Math.exp(-dt * 4)); this.at = jump ? run.s : this.at + this.pace * dt + (run.s - this.at - this.pace * dt) * (1 - Math.exp(-dt * 2.2));
    _b.subVectors(run.flight.position, track.at(run.s, _a)); this.off.lerp(_b, jump ? 1 : 1 - Math.exp(-dt * 3));
    const { flights, swarms } = this; for (const f of Object.values(flights)) f.begin(); for (const s of Object.values(swarms)) s.begin();
    this.#birds(dt, run, jump); if (this.string >= 0) this.#carrier(dt, run); this.#insects(now, dt, run); this.#seeds(now, run);
    for (const f of Object.values(flights)) f.end(); for (const s of Object.values(swarms)) s.end();
  }

  #birds(dt, run, jump) {
    const { eye, share } = this; let i = 0;
    for (const b of this.rounds) { if (i++ % 10 >= share * 10) continue; steer(b, dt); burst(b, this.#phase(b.rate, b.seed)); this.#flap(b, dt); this.#put(b); }
    for (const { from, to, birds } of this.trips) {
      if (run.s < from - 420 || run.s > to + 620) { for (const b of birds) b.join = b.leave = 0; continue; }
      for (const [k, b] of birds.entries()) {
        if (k % 10 >= share * 10) continue;
        const on = run.s > b.s - 105; if (jump) { b.join = on ? 1 : 0; b.leave = run.s > to ? 3 : 0; }
        if (!on && b.join === 0) { this.#sit(b, b.home, b.yaw, dt); this.#put(b); continue; }
        b.join = Math.min(1, b.join + dt / 1.5); if (run.s > to || b.leave) b.leave += Math.max(dt, 1e-4); if (b.leave > 3.6) continue;
        steer(b, dt); burst(b, this.#phase(b.rate, b.seed), 1); if (b.join < 1) { b.strong = 1.05; b.shut = 0; } this.#flap(b, dt, b.join < 1 ? 1.15 : 1); this.#put(b);
      }
    }
    for (const b of this.sitting) {
      const far = eye.distanceTo(b.seat);
      if (b.gone === null || jump) { b.gone = null; if (far > 1100) continue; if (far < 112 && dt) b.gone = 0; this.#sit(b, b.seat, b.yaw, dt); this.#put(b); continue; }
      if (b.gone < AWAY || far > 260 || b.gone > BACK) b.gone += dt;
      if (b.gone > BACK + 2.4) { b.gone = null; continue; }
      if (b.gone > AWAY && b.gone < BACK) { if (b.gone > AWAY + 7) b.gone = BACK + 0.001; continue; }
      steer(b, dt); const back = b.gone > BACK; burst(b, this.#phase(b.rate, b.seed)); if (!back && b.gone < 0.9) { b.strong = 1.1; b.shut = 0; b.legs = smoothstep(0.35, 0.0, b.gone); } if (back) { b.strong = b.gone > BACK + 1.9 ? 1 : 0; b.shut = 0.1; b.legs = smoothstep(BACK + 1.7, BACK + 2.2, b.gone); b.fan = 0.7 * b.legs; } this.#flap(b, dt); this.#put(b);
    }
  }

  // On its feet. It looks about in quick turns of the head, flicks its tail and now and then hops.
  #sit(b, at, yaw, dt) {
    const t = this.now + b.seed * 3, turn = (n, k) => { const i = Math.floor(t * n + k), f = smoothstep(0, 0.16, t * n + k - i), of = (j) => ((Math.sin((j + b.seed) * 91.7) * 43758.5) % 1); return of(i - 1) + (of(i) - of(i - 1)) * f; };
    const hop = (t * 0.31) % 1, up = hop < 0.05 ? 4 * (hop / 0.05) * (1 - hop / 0.05) : 0, face = yaw + 0.5 * turn(0.31, 0), wire = b.kind === SWALLOW ? 0.75 : 0.62;
    b.p.copy(at); b.p.y += b.size * 0.232 + up * 1.3; b.q.setFromEuler(_e.set(wire + 0.10 * turn(0.7, 2.2), face, 0, 'YXZ'));
    Object.assign(b, { strong: 0, shut: 1, rise: 0, legs: 1, puff: 0.55 + 0.45 * Math.sin(b.seed), look: 0.95 * turn(1.15, 5.1), nod: -0.45 + 0.35 * turn(0.9, 8.3), fan: 0, cock: -0.10 + 0.35 * Math.max(0, turn(1.7, 3.3)) ** 2, cord: 0, lean: 0 });
  }

  // The bird that carries a lantern down to the pond. It waits by the tree house, beating hard, and sets off when somebody
  // hooks on. Let go and it flies on without you for a while.
  #carrier(dt, run) {
    const string = STRINGS[this.string], line = lineOf(string), mine = run.zip && this.level.course.strings.indexOf(run.zip.string) === this.string, { hero: b, free } = this, t = this.now;
    const at = mine ? Math.min(line.length, run.zip.at) : string.along, fast = mine ? Math.min(1, run.zip.time / 0.9) : 0;
    if (mine) this.loose = { at, time: 0 }; else if (this.loose) { this.loose.time += dt; if (this.loose.time > 3.2 || this.loose.at < string.along + 4) this.loose = null; }
    const pose = (b, d, going, cord) => {
      line.at(d, b.p); line.at(Math.min(line.length, d + 9), _b); line.at(Math.max(0, d - 9), _c); _b.sub(_c).normalize();
      line.at(Math.min(line.length, d + 34), _a); const bend = _a.sub(b.p).normalize(), left = _b.z * bend.x - _b.x * bend.z; b.p.y += 4 + (1 - going) * 0.9 * Math.sin(t * 5.1);
      // Upright and rowing while it hovers, stretched out once it is on its way.
      b.q.setFromRotationMatrix(_m.lookAt(NIL, _b, UP)).multiply(_r.setFromAxisAngle(Z, clamp(left * 2.6, -0.9, 0.9) * going)).multiply(_q.setFromAxisAngle(X, 0.95 * (1 - going) + 0.06 * going)); const k = (t * 0.55) % 1, glide = going * smoothstep(0.42, 0.52, k) * smoothstep(1.0, 0.9, k);
      Object.assign(b, { strong: 1.15 - 0.85 * glide, shut: 0.30 * glide, rise: 0.12 + 0.10 * glide, fan: 0.9 - 0.65 * going, cock: -0.35 * (1 - going), legs: cord ? 1 : 0, cord, nod: -0.75 * (1 - going), look: 0.25 * Math.sin(t * 1.3) * (1 - going), puff: 0 }); this.#flap(b, dt, going > 0.5 ? 0.62 : 0.72); this.#put(b);
    };
    pose(b, at, fast, string.drop - 3.4);
    if (!mine && this.loose) { const { at: from, time } = this.loose; pose(free, Math.min(line.length, from + time * 92), 1, 0); }
  }

  #insects(now, dt, run) {
    const { swarms: { bee, dragonfly, butterfly }, share, eye, level: { track } } = this, you = run.flight.position, t = now, near = (p, far) => _a.subVectors(p, eye).lengthSq() < far * far && _a.dot(this.way) > -14;
    const wander = (o, h, out) => out.set(o.heart.x + o.wide * (noise3(o.seed, (t + h) * o.go, 1.1) * 1.5), o.heart.y + o.high * 1.5 * noise3(o.seed, (t + h) * o.go * 1.6, 5.7), o.heart.z + o.wide * (noise3(o.seed, (t + h) * o.go, 9.3) * 1.5));
    const face = (dir, roll = 0, pitch = 0) => _q.setFromRotationMatrix(_m.lookAt(NIL, dir, UP)).multiply(_r.setFromAxisAngle(Z, roll)).multiply(_r.setFromAxisAngle(X, pitch));
    // Rides come first, they are what you may hook.
    for (const { plan, i } of this.rides) {
      const ride = run.rides?.[i]; if (!ride || ride.out) continue; const fly = plan.kind === 'dragonfly', p = _c.copy(ride.position); p.y += (fly ? 0.9 : 1.5) * Math.sin(now * 2.7 + i);
      track.tangent(Math.min(ride.s + 14, track.length), _a); track.tangent(Math.max(0, ride.s - 14), _b); const left = _b.z * _a.x - _b.x * _a.z;
      face(_b.copy(ride.velocity).normalize(), clamp(left * 2.4, -0.8, 0.8) + 0.12 * Math.sin(now * 3.1 + i), fly ? 0 : 0.22); (fly ? dragonfly : bee).write(p, _q, fly ? 11 : 6.6, now * (fly ? 88 : 131), 1, 0, 0.3 + i * 0.17);
    }
    this.butterflies.forEach((o, i) => {
      if (i % 10 >= share * 10 || !near(o.heart, 520)) return; o.go = 0.16; wander(o, 0, _b); wander(o, 0.25, _c).sub(_b);
      // They bob with every beat and scatter from whoever comes by.
      const beat = now * o.rate + o.seed, glide = smoothstep(0.25, 0.45, noise3(o.seed, now * 0.5, 2.2)); _b.y += (1 - glide) * 1.7 * Math.cos(beat); _a.subVectors(_b, you); const off = _a.length(); if (off < 26) _b.addScaledVector(_a.setY(Math.abs(_a.y) + 3).normalize(), (26 - off) * 0.7);
      butterfly.write(_b, face(_c.normalize(), 0.5 * noise3(o.seed, now * 0.8, 4.4), 0.25), o.size, beat, 1 - 0.75 * glide, o.kind, o.tone);
    });
    this.bees.forEach((o, i) => { if (i % 10 >= share * 10 || !near(o.heart, 300)) return; o.go = 0.34; wander(o, 0, _b); wander(o, 0.2, _c).sub(_b).setY(_c.y * 0.3); _b.y += 0.5 * Math.sin(now * 4.7 + o.seed); bee.write(_b, face(_c.normalize(), 0.3 * Math.sin(now * 2.1 + o.seed), 0.35), o.size, now * 137 + o.seed, 1, 0, o.tone); });
    // A dragonfly stands still in the air and then is somewhere else.
    this.darts.forEach((o, i) => {
      if (i % 10 >= share * 10 || !near(o.heart, 700)) return; const k = now / o.every + o.seed, n = Math.floor(k), f = ease((k - n - 0.72) / 0.28), spot = (j, out) => out.set(o.heart.x + o.wide * noise3(o.seed, j * 3.7, 1.1) * 1.7, Math.max(WATER + 6, o.heart.y + o.high * 1.6 * noise3(o.seed, j * 3.7, 5.7)), o.heart.z + o.wide * noise3(o.seed, j * 3.7, 9.3) * 1.7);
      spot(n, _b); spot(n + 1, _c); _a.subVectors(_c, _b); _b.lerp(_c, f); _b.y += 0.35 * Math.sin(now * 3.9 + o.seed); dragonfly.write(_b, face(_a.setY(0).normalize(), 0, 0.10), o.size, now * 76 + o.seed, 1, 0, o.tone);
    });
  }

  // Winged seeds: the big ones hang in the way and turn, the small ones sail down all around.
  #seeds(now, run) {
    const { key } = this.swarms, { eye, share } = this;
    for (const { pad, i } of this.pads) {
      if (pad.position.distanceTo(eye) > 900) continue;
      const since = now - (run.padAt?.[i] ?? -99), hit = since >= 0 && since < 5.2, off = hit ? Math.min(1, since / 1.3) : 0, back = hit ? ease((since - 3.9) / 1.3) : 1, size = hit && since > 1.3 ? back : 1; if (size < 0.02) continue;
      // Flown through, it whirls off ahead of you.
      _b.copy(pad.position); _b.y += 0.8 * Math.sin(now * 1.3 + i * 2) + (since > 1.3 && hit ? 26 * (1 - back) : 26 * off * off); if (off && since <= 1.3) _b.addScaledVector(this.level.track.tangent(pad.s, _a), 95 * off * (1.2 - 0.5 * off));
      const turn = now * 4.6 + i * 1.7 + (hit && since <= 1.3 ? 26 * since * (1 - 0.35 * since) : 0); _q.setFromEuler(_e.set(0.16 * Math.sin(now * 0.9 + i), -turn, 0.16 * Math.cos(now * 0.8 + i), 'XZY')); key.write(_b, _q, pad.radius * 1.02 * size, now * 5, hit ? 0.25 * size : 1, 0, (i * 0.37) % 1);
    }
    this.keys.forEach((o, i) => {
      if (i % 10 >= share * 10) return; const long = o.top - o.low + 30, fall = ((now * o.pace + o.seed * 40) % long), y = o.top - fall; _b.set(o.x + 9 * noise3(o.seed, now * 0.12, 3) + 0.10 * fall, y, o.z + 9 * noise3(o.seed, now * 0.12, 8)); if (y < o.low - 2) return; _a.subVectors(_b, eye); if (_a.lengthSq() > 640 * 640 || _a.dot(this.way) < -10) return;
      _q.setFromEuler(_e.set(0.22 * Math.sin(o.seed), -(now * 9 + o.seed), 0.22 * Math.cos(o.seed), 'XZY')); key.write(_b, _q, o.size * Math.min(1, fall / 24), now * 7, 0, 0, o.tone);
    });
  }

  dispose() { for (const f of Object.values(this.flights)) f.geometry.dispose(); for (const s of Object.values(this.swarms)) s.dispose(); for (const m of [this.feather, this.body, this.film, this.trace]) m.dispose(); }
}
// How long a bird that took fright stays in sight, and when it comes back.
const AWAY = 2.7, BACK = 40;
