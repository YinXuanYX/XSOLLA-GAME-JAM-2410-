// Shared by the review scripts: levels, copies of a racer in mid flight, and pilots that fly on purpose or half blind.
import { Vector3 } from 'three';
import { FLIGHT } from '../../src/core/constants.js';
import { eyeFor, Pilot } from '../../src/game/pilot.js';
import { onBeat, Racer } from '../../src/race/Racer.js';
import { prefab } from '../../src/world/prefabs.js';
import { readBakes } from '../bakes.mjs';

// Two maps both register a prefab called `ridge` and the last one wins. RIDGE=own gives Cinder Maw its own back.
if (process.env.RIDGE === 'own') { await import('../../src/world/maps/caldera/course.js'); prefab('ridge'); }
const { COURSES } = await import('../../src/world/courses.js'), { Level } = await import('../../src/world/level.js');

export const DT = FLIGHT.STEP;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), _v = new Vector3(), _w = new Vector3();
export const levelOf = (id, change = (c) => c) => new Level(change(structuredClone(COURSES[id])), readBakes()[id]);
export const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

export function start(level, { slot = 0, skill = 0.7, seed = 1, make = Pilot, ...more } = {}) {
  const run = new Racer(level, { slot }), pilot = new make(run, { skill, seed, ...more });
  for (let i = 0; i < 60; i++) run.step(DT, pilot.step(DT));
  run.begin();
  return { run, pilot };
}

// The same racer again, so two ways to fly on can be compared from one moment. `shift` moves the race clock, which moves rides and beats.
export function copy({ run, pilot }, { shift = 0, seed = 1, make = Pilot, ...more } = {}) {
  const r = new Racer(run.level), p = new make(r, { skill: more.skill ?? 0.7, seed, ...more });
  for (const k of ['state', 'time', 'clock', 'tick', 's', 'nextGate', 'checkpoint', 'flow', 'charges', 'charge', 'chain', 'moteCursor', 'sinceGo', 'boon', 'place', 'behind', 'launched', 'primed', 'skim', 'farthest']) r[k] = run[k];
  r.time += shift;
  r.taken = run.taken.slice(); r.relics = run.relics.slice(); r.item = 'none';
  r.used = new Map(run.used); r.rested = new Map(run.rested); r.padAt.fill(-99);
  r.flight.position.copy(run.flight.position); r.flight.previous.copy(run.flight.previous); r.flight.velocity.copy(run.flight.velocity); r.flight.overdrive = run.flight.overdrive;
  for (const side of ['left', 'right']) { const a = run.flight.hooks[side], b = r.flight.hooks[side]; if (a.active) { r.flight.attach(side, a.anchor, a.lantern); b.time = a.time; } r.held[side] = run.held[side]; r.pressAge[side] = 9; }
  for (const k of ['yaw', 'pitch', 'wait', 'side', 'goal', 'held']) p[k] = pilot[k];
  for (const side of ['left', 'right']) p.input[side] = pilot.input[side];
  p.wait = Math.max(p.wait, 0);
  return { run: r, pilot: p, from: r.time };
}

// Flies until distance `to`. Returns seconds and everything that happened.
export function flyTo({ run, pilot }, to, { limit = 60, each } = {}) {
  const t0 = run.clock, events = [];
  while (run.s < to && run.state !== 'finished' && run.clock - t0 < limit) {
    run.step(DT, pilot.step(DT));
    each?.(run, pilot);
    for (const e of run.drain()) events.push({ ...e, at: Math.round(run.s), t: run.time });
  }
  return { time: run.clock - t0, speed: run.flight.speed, y: run.flight.position.y, events, count: (type) => events.filter((e) => e.type === type).length };
}

// Presses whichever of W A S D point most nearly along `want` (a flat vector).
function keys(input, want) {
  if (want.lengthSq() < 1) { input.moveX = 0; input.moveZ = 1; return; }
  const s = Math.sin(input.yaw), c = Math.cos(input.yaw), x = want.x * c - want.z * s, z = -want.x * s - want.z * c, a = Math.round(Math.atan2(x, z) / (Math.PI / 4)) * (Math.PI / 4);
  input.moveX = Math.round(Math.sin(a)); input.moveZ = Math.round(Math.cos(a));
}

// Flies through `pads` (indexes) on purpose. plan: { skip: [lantern s], cut: metres before the lantern to let go early, from: s }.
export class Brave extends Pilot {
  constructor(run, o) { super(run, o); this.plan = o.plan; this.flown = new Set(); }
  step(dt) {
    const { run, plan } = this, { level } = run, on = run.s > plan.from - 1;
    if (on) for (const l of level.lanterns) if (plan.skip.includes(Math.round(l.s))) run.used.set(l, run.clock);
    const had = this.side, input = super.step(dt);
    if (!on) return input;
    if (had && this.side && plan.cut && this.goal && this.goal.position.distanceTo(run.flight.position) < plan.cut && plan.pads.some((i) => level.pads[i].s > run.s)) { input[this.side] = false; this.side = null; this.wait = this.reaction; }
    const pad = plan.pads.map((i) => level.pads[i]).find((p) => p.s > run.s + 1 && run.time - run.padAt[level.pads.indexOf(p)] > 1.6);
    if (!pad || this.side && !plan.steerOnRope) return input;
    const p = run.flight.position, v = run.flight.velocity, d = _v.subVectors(pad.position, p).setY(0), way = level.track.tangent(run.s, _w).setY(0).normalize();
    const along = Math.max(1, d.dot(way)), t = along / Math.max(20, v.dot(way));
    // Sideways speed needed to be over the pad on arrival, less what we have.
    d.addScaledVector(way, -along).multiplyScalar(1 / Math.max(0.15, t)).sub(_w.copy(v).setY(0).addScaledVector(way, -v.dot(way)));
    keys(input, d.addScaledVector(way, 4));
    return input;
  }
}

// Hooks a ride (index of level.rides) when it is in reach past `from`.
export class Hitcher extends Pilot {
  constructor(run, o) { super(run, o); this.plan = o.plan; this.done = 0; }
  step(dt) {
    const { run, plan, yaw, pitch } = this, input = super.step(dt), p = run.flight.position;
    const free = !this.side, want = !this.done && run.s > plan.from && run.rides.find((r) => plan.rides.includes(r.plan) && !r.out && r.s > run.s + (plan.near ?? 8) && r.position.distanceTo(p) < (plan.reach ?? 98) && !run.level.solids.blocked(p, r.position, 4));
    if (!this.ride && want && free) { this.ride = want; this.since = 0; }
    if (!this.ride) return input;
    this.yaw = yaw; this.pitch = pitch; // only one of the two may turn the view
    const d = _v.subVectors(this.ride.position, input.eye), k = 1 - Math.exp(-this.turn * dt), hooked = Object.values(run.tow).some(Boolean);
    this.side = null; this.wait = this.reaction;
    this.yaw = wrap(this.yaw + wrap(Math.atan2(-d.x, -d.z) - this.yaw) * k); this.pitch += (Math.atan2(d.y, Math.hypot(d.x, d.z)) - this.pitch) * k;
    input.yaw = this.yaw; input.pitch = this.pitch; eyeFor(p, this.yaw, this.pitch, input.eye, input.aim);
    if (hooked) this.on = (this.on ?? 0) + dt;
    this.since += dt;
    input.left = false; input.right = hooked || d.normalize().dot(input.aim) > Math.cos(0.08);
    if ((this.on && !hooked) || this.on > (plan.hold ?? 9) || this.since > 3.2 || (!this.on && this.since > 1.2)) { if (hooked) input.right = false; this.done = this.on ? 1 : 2; this.ride = null; this.wait = 0; }
    return input;
  }
}

// Someone on their first race: only goes for a lantern that is on the screen and not behind something, takes `pause` seconds to
// decide, hardly uses A and D, and looks where they are flying or at the gate when there is no lantern.
export class Newcomer extends Pilot {
  constructor(run, o) { super(run, { ...o, skill: o.skill ?? 0.25 }); this.pause = o.pause ?? 0.35; this.lost = 0; this.lostAt = []; this.nudge = 0; }
  step(dt) {
    const { run } = this, { level, flight } = run, p = flight.position, yaw = this.yaw, pitch = this.pitch, hidden = [];
    let seen = null;
    eyeFor(p, yaw, pitch, _eye, _aim);
    for (const l of level.lanterns) {
      if (l.s < run.s + 9 || l.s > run.s + 260 || l === this.goal && this.side) continue;
      const pos = level.lanternAt(l, run.clock), d = _v.subVectors(pos, _eye), used = run.clock - (run.used.get(l) ?? -9) < 1.4;
      const ok = !used && Math.abs(wrap(Math.atan2(-d.x, -d.z) - yaw)) < 0.92 && Math.abs(Math.atan2(d.y, Math.hypot(d.x, d.z)) - pitch) < 0.66 && !level.solids.blocked(_eye, pos, 5);
      if (ok) { seen ??= l; if (seen === l) continue; }
      if (!seen) { hidden.push([l, run.used.get(l)]); run.used.set(l, run.clock); }
    }
    const had = this.side, input = super.step(dt);
    for (const [l, t] of hidden) t === undefined ? run.used.delete(l) : run.used.set(l, t);
    if (had && !this.side) this.wait += this.pause * (0.4 + this.random() * 1.2);
    if (!seen && !this.side && run.state === 'running') {
      const gate = level.gates.find((g) => g.s > run.s + 3), d = _v.subVectors(gate.position, _eye), v = flight.velocity;
      const inView = Math.abs(wrap(Math.atan2(-d.x, -d.z) - yaw)) < 0.92 && !level.solids.blocked(_eye, gate.position, 5);
      const to = inView ? d : _w.copy(v).setY(Math.max(v.y, -0.3 * Math.hypot(v.x, v.z))), k = 1 - Math.exp(-3 * dt);
      this.yaw = wrap(yaw + wrap(Math.atan2(-to.x, -to.z) - yaw) * k); this.pitch = pitch + (Math.atan2(to.y, Math.hypot(to.x, to.z)) - pitch) * k;
      input.yaw = this.yaw; input.pitch = this.pitch; eyeFor(p, this.yaw, this.pitch, input.eye, input.aim);
      if (!run.inCurrent) { this.lost += dt; if (!inView) this.lostAt.push(run.s); }
    }
    if ((this.nudge -= dt) <= 0) { this.nudge = 0.5; this.steer = this.random() < 0.5; }
    if (!this.steer) input.moveX = 0;
    return input;
  }
}
const _eye = new Vector3(), _aim = new Vector3();
export { onBeat, Pilot, Racer };
