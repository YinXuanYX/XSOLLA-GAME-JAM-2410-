import { Vector3 } from 'three';
import { BURST, FLIGHT, FLOW } from '../core/constants.js';
import { SIDES } from '../core/flight.js';
import { ADRIFT, ITEMS, JAM_SECONDS } from '../net/protocol.js';
import { Clash } from './Clash.js';
import { Run } from '../game/run.js';
import { clamp, lerp, smoothstep } from '../core/noise.js';
import { RULES } from '../world/maps/rules.js';

const RIVAL_CONE = Math.cos((7 * Math.PI) / 180);
const RIVAL_RANGE = 95, TOW_SECONDS = 1.6, TOW_REST = 2;
// The longer you hang on to a rival, the harder you are slung when you let go.
const SLING = { least: 0.35, full: 1.4, boost: [12, 28], over: 18, flow: 0.25 };
const HIT = { keep: 0.75, floor: 45 };  // speed left after a strike
const DRAFT = { near: 7, far: 55, wide: 7, warm: 0.35, flow: 0.10, mate: 1.5 };
const FORMATION = { near: 50, speed: 40, warm: 0.6, flow: 0.06 };  // metres to a teammate, m/s, seconds until it counts
const RELIC_REACH = 8.5;
const GALE = { seconds: 2, extra: 2, per: 200, push: 42, over: 20 };
const TAILWIND = { most: 9, per: 22, push: 14 };  // for people far behind: a higher top speed and some help to reach it
const WARD_SECONDS = 12;
const RIDE = { range: 105, cone: Math.cos((10 * Math.PI) / 180), seconds: 2.6, boost: 20, over: 18 };
const PAD_REST = 1.6;
const SKIM = { speed: 45, flow: 0.35, over: 6 };
const TOSS = { over: 1.6, keep: 0.86, up: 27 };
const WAVE = { flow: 0.2, high: 30, warn: 150, crest: 13, lift: 62 };
// A ride down the flood: `reach` metres above the water it catches you, and `hover` above it you are held.
// `rise` and `fade` follow the crest the river's shader draws behind each front.
const RAPID = { reach: 5, least: 42, hover: 2.5, climb: 6, most: 20, ahead: 40, turn: 7, lean: 0.75, rise: 10, fade: 44, pop: 18, vault: 30, kick: 12 };
// Slapped: the share of your own speed you keep, seconds without hooks, and how close a miss counts as dodged.
const SLAP = { keep: 0.15, daze: 0.7, flow: 0.5, dodge: 14, reward: 0.12 };

// Fire makes you faster. Every new fire you reach while the last one still burns makes it hotter, up to `over.length`.
const BLAZE = { seconds: 3.2, over: [10, 14, 18, 23] };

// Whether something that works on a beat is on at `time`: { every, on, phase }, all in seconds.
// `then: { from, every, on, phase }` is another beat it changes to later in the race.
export function onBeat(beat, time) {
  if (!beat) return true;
  const { every, on, phase = 0 } = beat.then && time >= beat.then.from ? beat.then : beat;
  return (((time + phase) % every) + every) % every < on;
}
const START = { early: -0.18, late: 0.22, boost: 26, over: 16 };
// How hard things fall on this map, 1 being usual, and what a lighter map gives back where no wind is worked out.
const gravityOf = (run) => run.level.course.gravity ?? 1;
const ease = (run) => { const g = gravityOf(run); return g === 1 ? null : run.field.set(0, FLIGHT.GRAVITY * (1 - g), 0); };
// A blade that turns in the way: how thick it is, what is left of your speed, how hard it bats you aside.
const HAND = { thick: 2.6, keep: 0.8, bat: 24, rest: 1.2 };

// A run flown against others. It adds the grid, rivals you can hook, slipstream and relics.
// Flight itself is untouched. The game and the server's bots both drive this class.
export class Racer extends Run {
  // rivals: [{ id, position: Vector3, velocity: Vector3, s, out }], kept up to date by the owner.
  // `solo` flies the map alone: no grid and no signal, the clock starts with the first hook like on any other course.
  // `items` false leaves the relics alone. `fair` takes away what helps those behind. `team` is 0, 1 or null, and rivals who
  // have the same `team` are teammates.
  constructor(level, { rivals = [], slot = 0, human = false, solo = false, shared = false, items = true, fair = false, team = null } = {}) {
    super(level);
    this.rivals = rivals;
    this.slot = slot;
    this.human = human;
    this.solo = solo;
    this.shared = shared;
    this.items = items;
    this.fair = fair;
    this.team = team;
    this.restart();
  }

  #mate(rival) { return this.team !== null && rival.team === this.team; }

  restart() {
    super.restart();
    if (this.slot === undefined) return;
    this.held = { left: false, right: false };
    this.grid = this.solo ? this.level.spawn : this.level.gridAt(this.slot);
    this.flight.reset(this.grid);
    this.state = this.solo ? 'ready' : 'grid';
    this.pressed = { left: null, right: null };
    this.sinceGo = 0;
    this.clash = this.level.course.clash ? new Clash(this.level.course.clash) : null;
    this.breach = 0;
    this.submerged = false;
    this.boon = 1;       // how much more Flow the field's order earns us
    this.place = 1;
    this.behind = 0;     // metres to the next racer ahead. The owner keeps these three up to date
    this.drafting = false;
    this.formation = 0;  // how settled we are beside a teammate, 1 when it fills Flow
    this.formed = false;
    this.tailwind = false;
    this.item = null;
    this.launched = this.solo;   // a perfect start needs a signal
    this.primed = false;
    this.jam = this.gale = this.ward = this.draft = 0;
    this.tow = { left: null, right: null };
    this.rested = new Map();
    this.relics = new Uint8Array(this.level.relics.length);
    this.padAt = new Float32Array(this.level.pads.length).fill(-9);
    this.skim = 0;
    this.batted = -9;
    this.rapid = 0;      // seconds left of a ride down the flood
    this.ridden = false; // one ride, then it takes a new hook to earn another
    this.burn = 0;       // seconds the fire on us still lasts
    this.heat = 0;       // how hot it is, 0 while we are not burning
    // Each racer keeps their own copy, because the server's rooms share one level.
    this.rides = this.level.rides.map((plan, i) => ({ id: `ride${i}`, plan, position: new Vector3(), velocity: new Vector3(), s: 0, out: true }));
    this.waves = this.level.waves.map((plan) => ({ plan, s: 0, out: true, on: 0, ahead: Infinity }));
    this.rules = RULES[this.level.course.biome];
    this.rules?.restart(this);
    this.slaps = this.level.slaps.map((plan) => ({ plan, met: false, stage: null, hit: null, hitAt: -9, closest: Infinity }));
  }

  // `first` and `last` bound the race time at which one may set out, for things that come by once.
  // Rides are a pure function of race time, so every screen and every bot sees the same one in the same place.
  carry() {
    const { track } = this.level;
    for (const ride of this.rides) {
      if (this.rules?.move?.(ride, this.time, this.level)) continue;
      const { from, to, r = 0, u = 0, speed, every, phase = 0, first = -Infinity, last = Infinity } = ride.plan, since = (((this.time + phase) % every) + every) % every, entered = this.time - since;
      ride.s = from + since * speed;
      ride.out = ride.s > to || entered < first - 0.01 || entered > last + 0.01;
      track.place(Math.min(ride.s, to), r, u, ride.position);
      if (ride.plan.y !== undefined) ride.position.y = ride.plan.y;   // what floats keeps its height, whatever the line does
      track.tangent(Math.min(ride.s, to), ride.velocity).multiplyScalar(speed);
    }
    for (const wave of this.waves) {
      const { from, to, speed, at, every = Infinity } = wave.plan, since = this.time - at;
      // Something that tolls is heard by whoever is near enough.
      const beat = every === Infinity ? 0 : Math.floor(since / every);
      if (wave.plan.toll && since >= 0 && beat !== wave.beat && this.state === 'running') this.emit('toll', { plan: wave.plan });
      wave.beat = since < 0 ? undefined : beat;
      wave.s = from + (every === Infinity ? since : since % every) * speed;
      wave.out = since < 0 || wave.s > to;
    }
  }

  // How many metres a flood's crest is past us, or 0 where it has not been. It may run `lead` metres ahead of the part that carries you.
  #behind({ depth, from, to, at, speed, lead = 0 }) {
    return depth && this.s > from && this.s < to && this.time > at ? Math.max(0, from + (this.time - at) * speed + lead - this.s) : 0;
  }

  // A wave with a `depth` leaves the water that much higher behind its crest. How high the water stands here, or -Infinity.
  get water() {
    let y = -Infinity;
    for (const { plan } of this.waves) if (this.#behind(plan) > 0) y = Math.max(y, (plan.y ?? 0) + plan.depth);
    return y;
  }

  // The same with the crest on top, which stands well above the water that settles behind it.
  #surface() {
    let rise = 0;
    for (const { plan } of this.waves) {
      const gone = this.#behind(plan);
      if (gone > 0) rise = Math.max(rise, RAPID.rise * Math.exp(-gone / RAPID.fade));
    }
    return this.water + rise;
  }

  // The start signal. A hook pressed right on it is a perfect start.
  begin() {
    if (this.state !== 'grid') return;
    this.state = 'running';
    this.emit('start');
    const best = Math.max(...SIDES.map((side) => this.pressed[side] ?? -Infinity));
    this.primed = best > START.early;
  }

  gain(amount) { super.gain(amount * (this.fair ? 1 : this.boon ?? 1)); }

  step(dt, input) {
    if (this.state === 'grid') return this.#wait(dt, input);
    if (this.state === 'finished') return this.solo ? undefined : this.#glide(dt);
    this.sinceGo += dt;
    this.carry();
    this.jam = Math.max(0, this.jam - dt);
    this.ward = Math.max(0, this.ward - dt);
    if (input.item && this.item) this.#use();
    for (const side of SIDES) {
      const tow = this.tow[side], h = this.flight.hooks[side];
      if (!tow) continue;
      if (h.active) h.anchor.copy(tow.rival.position);
      const floor = tow.rival.floor ?? tow.rival.plan?.floor, low = floor !== undefined && this.flight.position.y < floor && this.flight.velocity.y < 0;
      if (!h.active || low || tow.rival.out || h.time > (tow.rival.plan ? tow.rival.plan.seconds ?? RIDE.seconds : TOW_SECONDS) || h.anchor.distanceTo(this.flight.position) < FLIGHT.LANTERN_PASS) this.#letGo(side, h.active);
    }
    const jammed = this.jam > 0, { chain, farthest, burstCooldown, s: was } = this;
    super.step(dt, jammed ? Object.assign(_jammed, input, { left: false, right: false, burst: false }) : input);
    this.#claim(chain);
    this.#surge();
    if (this.state !== 'running') { this.rapid = 0; return; }
    if (this.burstCooldown > burstCooldown) this.rapid = 0;   // a Burst goes where you point it, so it ends the ride
    const entry = this.level.course.cityEntry;
    if (farthest < entry && this.farthest >= entry) this.emit('cityRise');
    this.#blow(dt);
    this.#help(dt);
    this.#draft(dt);
    this.#form(dt);
    this.#collect();
    this.#throw();
    this.#bat();
    this.#skimmed(dt);
    this.#blaze(dt);
    this.#surf(dt);
    this.#rapids(dt, input);
    this.#toss();
    this.clash?.step(this);
    if (this.level.course.waterline != null) this.#updateBreach(dt);
    this.rules?.step(this, dt);
    this.#swat();
    const { turn } = this.level.course;
    // The big moment of a map comes at a time for everybody, or for each as they pass a spot.
    if (turn && (turn.s === undefined ? this.time >= turn.at && this.time - dt < turn.at : this.s >= turn.s && was < turn.s)) this.emit('turn', turn);
  }

  #updateBreach(dt) {
    const height = this.flight.position.y - this.level.course.waterline;
    this.breach = Math.max(0, this.breach - dt);
    // Require a real dive before another exit. Skimming a ripple can't strobe the screen.
    if (height < -5) this.submerged = true;
    if (this.submerged && height >= 0) {
      this.submerged = false;
      this.breach = 1;
      this.emit('breach');
    }
  }

  // On the grid only gravity acts. Presses are remembered so an early one counts from the signal.
  #wait(dt, input) {
    this.clock += dt;
    this.carry();
    for (const side of SIDES) this.pressed[side] = input[side] ? (this.pressed[side] ?? 0) - dt : null;
    this.flight.step(dt, _still, ease(this));
  }

  // The last ring before the line fills the Burst of everyone but the leader, so it is never over early.
  #surge() {
    const last = this.level.gates.length - 2;
    if (this.fair || last < 1 || this.place < 2 || !this.events.some((e) => e.type === 'gate' && e.index === last && !e.seen && (e.seen = true))) return;
    this.charges = BURST.MAX_CHARGES;
    this.emit('surge');
  }

  // Past the line you sail on and slow down.
  #glide(dt) {
    const { flight } = this;
    this.clock += dt;
    flight.velocity.multiplyScalar(Math.exp(-0.7 * dt)).y += FLIGHT.GRAVITY * gravityOf(this) * 0.85 * dt;
    flight.step(dt, _still, ease(this));
  }

  // Reads the hooks fired in this step: tows, the vault off the flood, and the perfect start.
  #claim(chain) {
    for (const e of this.events) {
      if (e.type !== 'hook' || e.seen) continue;
      e.seen = true;
      const t = this.targets[e.side];
      if (t.kind === 'rival') {
        const boost = t.rival.plan?.hookBoost;
        if (boost && !Object.values(this.tow).some(tow => tow?.rival === t.rival)) {
          this.flight.boost(_dir.copy(t.rival.velocity).normalize(), boost, RIDE.over);
          this.emit('rideBoost', { name: t.rival.plan.name });
        }
        this.tow[e.side] = { rival: t.rival };
        e.rival = t.rival.id;
        this.chain = chain; // hooking a rival keeps the rhythm going
        this.gain(FLOW.SYNC);
        this.emit('tow', { rival: t.rival.id });
        if (t.rival.plan?.fire) this.#ignite();
      }
      this.ridden = false;
      if (this.rapid > 0 && this.state === 'running') this.#vault();
      if (!this.launched) {
        this.launched = true;
        if (this.primed || this.sinceGo < START.late) {
          this.flight.boost(_dir.subVectors(e.point, this.flight.position).normalize(), START.boost, START.over);
          this.emit('launch');
        }
      }
    }
  }

  #letGo(side, active) {
    const { rival } = this.tow[side], { flight } = this, held = flight.hooks[side].time;
    this.tow[side] = null;
    // With both hooks on the same rival only the first one slings.
    const spent = this.clock - (this.rested.get(rival.id) ?? -9) < TOW_REST;
    this.rested.set(rival.id, this.clock);
    if (active) flight.release(side);
    const power = clamp((held - SLING.least) / (SLING.full - SLING.least), 0, 1), paid = !spent && !(rival.out && !rival.plan) && held >= SLING.least;
    if (paid && rival.plan) flight.boost(_dir.copy(rival.velocity).normalize(), RIDE.boost, RIDE.over);
    else if (paid) flight.boost(_dir.copy(flight.velocity).normalize(), lerp(...SLING.boost, power), SLING.over);
    if (active) this.emit('release', { side, speed: flight.speed });
    if (!paid) return;
    this.gain(SLING.flow);
    this.emit('slingshot', { rival: rival.id, power });
  }

  aimAt(eye, aim) {
    super.aimAt(eye, aim);
    if (this.state !== 'running' && !(this.state === 'ready' && this.level.course.rides?.some(r => r.hookBoost))) return;
    const p = this.flight.position;
    let best = null, top = 0;
    for (const rival of [...this.rides, ...this.rivals]) {
      if (rival.out || this.clock - (this.rested.get(rival.id) ?? -9) < TOW_REST) continue;
      const far = rival.position.distanceTo(p);
      if (far > (rival.plan ? RIDE.range : RIVAL_RANGE) || far < FLIGHT.LANTERN_PASS + 6) continue;
      // How squarely you point at it, 0 at the edge of its cone.
      const cone = rival.plan ? RIDE.cone : RIVAL_CONE;
      const cos = (_dir.subVectors(rival.position, eye).normalize().dot(aim) - cone) / (1 - cone);
      if (cos <= top || this.level.solids.blocked(p, rival.position, 4)) continue;
      top = cos;
      best = rival;
    }
    if (!best) return;
    // Lanterns win unless you point more squarely at the rival.
    for (const side of SIDES) {
      const t = this.targets[side];
      if (this.tow[side] || (t.kind === 'lantern' && t.score > top)) continue;
      Object.assign(t, { kind: 'rival', rival: best, lantern: null, score: top, distance: best.position.distanceTo(p) });
      t.point.copy(best.position);
      t.normal.set(0, 1, 0);
    }
  }

  #blow(dt) {
    if (!(this.gale > 0)) return;
    this.gale -= dt;
    const { flight, level } = this;
    level.track.tangent(this.s + 10, _dir).lerp(_to.copy(flight.velocity).normalize(), 0.25).normalize();
    flight.velocity.addScaledVector(_dir, GALE.push * dt);
    flight.velocity.y += FLIGHT.GRAVITY * gravityOf(this) * 0.6 * dt;
    flight.overdrive = Math.max(flight.overdrive, GALE.over);
  }

  // People who have lost touch with the field get a tailwind until they are back in it. Bots do without.
  #help(dt) {
    const { flight } = this, was = this.tailwind;
    this.tailwind = this.human && !this.fair && this.behind > ADRIFT * (was ? 0.7 : 1);
    if (!this.tailwind) return;
    if (!was) this.emit('tailwind');
    const over = Math.min(TAILWIND.most, 2 + (this.behind - ADRIFT * 0.7) / TAILWIND.per), speed = flight.speed;
    flight.overdrive = Math.max(flight.overdrive, over);
    if (speed > 30) flight.velocity.multiplyScalar(1 + (TAILWIND.push * dt) / speed);
  }

  // Flying in someone's wake fills Flow. It never changes your speed by itself.
  #draft(dt) {
    const { flight } = this, v = flight.velocity, speed = v.length();
    let inWake = false, worth = 1;
    if (speed > 40) {
      _dir.copy(v).multiplyScalar(1 / speed);
      for (const rival of this.rivals) {
        if (rival.out) continue;
        const ahead = _to.subVectors(rival.position, flight.position).dot(_dir);
        if (ahead < DRAFT.near || ahead > DRAFT.far) continue;
        if (_to.addScaledVector(_dir, -ahead).length() >= DRAFT.wide * smoothstep(0, 1, 1.2 - ahead / DRAFT.far)) continue;
        inWake = true;
        if (this.#mate(rival)) { worth = DRAFT.mate; break; }
      }
    }
    const before = this.draft;
    this.draft = inWake ? Math.min(1, before + dt / DRAFT.warm) : Math.max(0, before - dt * 2);
    if (this.draft < 0.3) this.drafting = false;
    if (this.draft < 1) return;
    this.gain(DRAFT.flow * worth * dt);
    if (!this.drafting) this.emit('draft');
    this.drafting = true;
  }

  // Close to a teammate you both fill Flow, whoever is in front. Each works it out alone, from where the other is.
  #form(dt) {
    if (this.team === null) return;
    const { position: p, speed } = this.flight;
    const near = speed > FORMATION.speed && this.rivals.some((r) => this.#mate(r) && !r.out && r.position.distanceToSquared(p) < FORMATION.near ** 2);
    this.formation = near ? Math.min(1, this.formation + dt / FORMATION.warm) : Math.max(0, this.formation - dt / 2);
    if (this.formation === 0) this.formed = false;
    if (this.formation < 1) return;
    this.gain(FORMATION.flow * dt);
    if (!this.formed) this.emit('formation');
    this.formed = true;
  }

  #collect() {
    if (!this.items || this.item) return;
    this.level.relics.forEach((r, i) => {
      if (this.relics[i] || Math.abs(r.s - this.s) > 30) return;
      if (r.position.distanceToSquared(this.flight.position) > RELIC_REACH * RELIC_REACH) return;
      this.relics[i] = 1;
      this.item = 'rolling';
      this.emit('relic', { index: i, position: r.position });
    });
  }

  // Rings, geysers and the like. `kick` goes along the course, or along `way` if the pad has one. `lift` goes up.
  // `bounce` gives back that much of the speed you fall in with, `take` first takes away that much of the speed you have,
  // and `fire` sets you alight.
  #throw() {
    const { flight, level } = this;
    level.pads.forEach((pad, i) => {
      if (Math.abs(pad.s - this.s) > 60 || this.time - this.padAt[i] < PAD_REST || !onBeat(pad.beat, this.time)) return;
      _to.subVectors(flight.position, pad.position);
      if (pad.column) { if (_to.y < 0 || _to.y > pad.column) return; _to.y = 0; }
      if (_to.length() > pad.radius) return;
      this.padAt[i] = this.time;
      const fall = Math.max(0, -flight.velocity.y);
      if (pad.take) flight.velocity.multiplyScalar(1 - pad.take);
      (pad.way ? _dir.fromArray(pad.way) : level.track.tangent(pad.s + 20, _dir)).multiplyScalar(pad.kick).setY(_dir.y + pad.lift + fall * (pad.bounce ?? 0));
      if (pad.lift) flight.velocity.y = Math.max(flight.velocity.y, 0);
      flight.boost(_dir, 1, Math.min(20, pad.kick));
      this.gain(FLOW.SYNC);
      this.emit('pad', { index: i, pad, fall });
      if (pad.fire) this.#ignite();
    });
  }

  // The hands of a clock sweep round on the race clock. They cut your ropes and knock you sideways. You keep most of your
  // climb, and they never end a run.
  #bat() {
    const { flight, level } = this, { position: p, velocity: v } = flight;
    if (!level.course.hands || this.time - this.batted < HAND.rest) return;
    for (const { center: [x, y, z], length, width, arms, speed, phase = 0 } of level.course.hands) {
      if (Math.abs(p.y - y) > HAND.thick) continue;
      const dx = p.x - x, dz = p.z - z, far = Math.hypot(dx, dz);
      if (far > length || far < 3) continue;
      const gap = (Math.PI * 2) / arms, off = (((Math.atan2(-dz, dx) - phase - this.time * speed) % gap) + gap) % gap;
      if (Math.min(off, gap - off) * far > width / 2 + FLIGHT.RADIUS) continue;
      this.batted = this.time;
      for (const side of SIDES) if (flight.hooks[side].active) { flight.release(side); this.emit('release', { side, speed: flight.speed }); }
      const way = Math.sign(speed);
      v.set((dz / far) * way * HAND.bat, v.y * HAND.keep, (-dx / far) * way * HAND.bat);
      this.flow *= 0.5;
      this.chain = 0;
      this.emit('bat');
      return;
    }
  }

  // Flying low and fast over the floor of a map that rewards it.
  #skimmed(dt) {
    const { skim: zone } = this.level, { flight } = this;
    const low = zone && flight.position.y - zone.y < zone.high && flight.speed > SKIM.speed;
    const before = this.skim;
    this.skim = low ? Math.min(1, before + dt * 3) : Math.max(0, before - dt * 3);
    if (!low) return;
    this.gain(SKIM.flow * dt);
    flight.overdrive = Math.max(flight.overdrive, SKIM.over * this.skim);
    if (before < 1 && this.skim === 1) this.emit('skim');
    if (zone.fire && this.skim === 1) this.burn > 0 ? (this.burn = Math.max(this.burn, 1)) : this.#ignite();
  }

  #ignite() {
    this.heat = this.burn > 0 ? Math.min(BLAZE.over.length, this.heat + 1) : 1;
    this.burn = BLAZE.seconds;
    this.emit('ignite', { heat: this.heat });
  }

  #blaze(dt) {
    if (!(this.burn > 0)) return;
    this.burn = Math.max(0, this.burn - dt);
    if (this.burn > 0) this.flight.overdrive = Math.max(this.flight.overdrive, BLAZE.over[this.heat - 1]);
    else this.heat = 0;
  }

  // A wave runs down the course on the race clock. On its face you are carried, above or behind it you are not.
  #surf(dt) {
    const { flight, level } = this;
    for (const wave of this.waves) {
      const { length = 60, high = WAVE.high, push = 20, over = 14 } = wave.plan, ahead = this.s - wave.s;
      // You hear it before it has you.
      if (!wave.out && ahead < WAVE.warn && wave.ahead >= WAVE.warn && ahead > 0) this.emit('swell', { plan: wave.plan });
      wave.ahead = wave.out ? Infinity : ahead;
      const on = !wave.out && ahead > -8 && ahead < length && flight.position.y - (wave.plan.y ?? 0) < high;
      const before = wave.on;
      wave.on = on ? Math.min(1, before + dt * 4) : Math.max(0, before - dt * 2);
      if (!on) continue;
      flight.overdrive = Math.max(flight.overdrive, over);
      flight.velocity.addScaledVector(level.track.tangent(this.s, _dir), push * dt);
      // The face holds you up, so nobody who has caught it falls in.
      const deep = (wave.plan.y ?? 0) + (wave.plan.depth ?? 0) + WAVE.crest - flight.position.y;
      if (deep > 0 && flight.velocity.y < 14) flight.velocity.y += WAVE.lift * Math.min(1, deep / 6) * dt;
      this.gain(WAVE.flow * dt);
      if (before < 1 && wave.on === 1) this.emit('surf', { plan: wave.plan });
    }
  }

  // Letting go low and fast over the flood catches its surface for a moment. It carries you round the bends, and where
  // you look and strafe picks your side of the river. Hook before it is over to vault out.
  #rapids(dt, { yaw, moveX }) {
    const zone = this.level.course.rapids;
    if (!zone) return;
    const { flight, level: { track } } = this, { position: p, velocity: v, hooks } = flight;
    const surface = this.s > zone.from && this.s < zone.to ? this.#surface() : -Infinity;
    if (!(this.rapid > 0)) {
      if (this.ridden || v.y >= 0 || p.y > surface + RAPID.reach || hooks.left.active || hooks.right.active) return;
      const aside = _to.subVectors(p, track.at(this.s, _dir)).dot(track.right(this.s, _dir));
      if (Math.abs(aside) > zone.width || v.dot(track.tangent(this.s, _dir).setY(0).normalize()) < RAPID.least) return;
      this.rapid = zone.seconds;
      this.ridden = true;
      this.emit('rapid');
    }
    this.rapid = Math.max(0, this.rapid - dt);
    if (this.rapid === 0 || surface === -Infinity) {
      this.rapid = 0;
      v.y = RAPID.pop;
      return;
    }
    const ahead = this.s + RAPID.ahead, sin = Math.sin(yaw), cos = Math.cos(yaw);
    track.right(ahead, _dir);
    const lean = clamp(_dir.x * (cos * moveX - sin) - _dir.z * (sin * moveX + cos), -1, 1);
    track.place(ahead, lean * zone.width * RAPID.lean, 0, _to).sub(p).setY(0).normalize().multiplyScalar(zone.speed);
    v.lerp(_to, 1 - Math.exp(-RAPID.turn * dt));
    v.y = clamp((surface + RAPID.hover - p.y) * RAPID.climb, -RAPID.most, RAPID.most);
    flight.overdrive = FLIGHT.HARD_CAP - FLIGHT.CAP;
  }

  // The new hook stays on and pulls from the first moment.
  #vault() {
    const { flight } = this, { velocity: v } = flight;
    this.rapid = 0;
    flight.boost(_dir.copy(v).setY(0).normalize(), RAPID.kick, FLIGHT.HARD_CAP - FLIGHT.CAP);
    v.y = RAPID.vault;
    this.gain(FLOW.SYNC);
    this.emit('vault');
  }

  // Water that a wave has stirred up does not swallow anyone. It throws them back out, slower and out of rhythm.
  #toss() {
    const { flight } = this, { position: p, velocity: v } = flight, top = this.water + TOSS.over;
    if (this.rapid > 0 || p.y > top || v.y > 0) return;
    p.y = top;
    v.multiplyScalar(TOSS.keep).setY(TOSS.up);
    this.flow *= 0.5;
    this.chain = 0;
    this.emit('toss');
  }

  // Something huge that swings across the way on the race clock. The map's own pure functions say when it winds up and
  // whom it meets, and its picture is drawn from the same ones. One swing meets each racer once.
  #swat() {
    const { flight } = this;
    for (const slap of this.slaps) {
      const { plan } = slap, { index, back, stage } = plan.at(this.time), near = clamp(1 - (plan.from - this.s) / plan.warn, 0, 1);
      const within = near > 0 && this.s < plan.to;
      if (within && !slap.met) { slap.met = true; this.emit('giant', { title: plan.title, line: plan.line }); }
      if (stage !== slap.stage) {
        // It is past, and all you felt was the wind of it.
        if (slap.stage === 'swing' && slap.closest < SLAP.dodge) { this.gain(SLAP.reward); this.emit('dodge', { strength: 1 - slap.closest / SLAP.dodge }); }
        slap.stage = stage;
        slap.closest = Infinity;
        if (within && stage !== 'rest') this.emit(stage === 'wind' ? 'windup' : 'swing', { back, near });
      }
      if (stage !== 'swing' || this.s < plan.from || this.s > plan.to || slap.hit === index) continue;
      _blow.far = Infinity;
      const blow = plan.blow(this.time, flight.position, _blow);
      if (!blow) { slap.closest = Math.min(slap.closest, _blow.far); continue; }
      slap.hit = index;
      slap.closest = Infinity;
      if (this.ward > 0) { this.ward = 0; this.emit('braced'); continue; }
      const { velocity: v } = flight;
      v.multiplyScalar(SLAP.keep);
      v.y = Math.max(v.y, 0);
      v.add(blow.velocity);
      slap.hitAt = this.time;
      this.jam = Math.max(this.jam, SLAP.daze);
      this.gale = 0;
      this.flow *= SLAP.flow;
      this.chain = 0;
      this.emit('slap', { back, way: blow.velocity.clone(), position: flight.position.clone() });
    }
  }

  // The server decides what a relic held.
  give(kind) {
    if (this.item !== 'rolling' || !ITEMS[kind]) return;
    this.item = kind;
    this.emit('item', { kind });
  }

  #use() {
    const kind = this.item;
    if (!ITEMS[kind] || this.state !== 'running') return;
    this.item = null;
    if (kind === 'gale') this.gale = GALE.seconds + (this.fair ? 0 : clamp(this.behind / GALE.per, 0, GALE.extra));
    if (kind === 'ward') this.ward = WARD_SECONDS;
    this.emit('use', { kind });
  }

  // Another racer's bolt or pulse arrives. Returns whether it landed.
  strike(kind, from) {
    if (this.state !== 'running') return false;
    if (this.ward > 0) {
      this.ward = 0;
      this.emit('blocked', { kind, from });
      return false;
    }
    this.jam = JAM_SECONDS;
    const { velocity: v } = this.flight, speed = v.length();
    if (speed > HIT.floor) v.multiplyScalar(Math.max(HIT.floor, speed * HIT.keep) / speed);
    this.gale = 0;
    this.flow *= 0.5;
    this.chain = 0;
    this.emit('struck', { kind, from });
    return true;
  }

  // Takes up a race again after `gates` gates.
  resume(gates) {
    this.nextGate = gates;
    this.checkpoint = gates - 1;
    this.launched = true;
    this.respawn();
  }

  respawn() {
    super.respawn();
    this.breach = 0;
    this.submerged = false;
    this.rapid = this.burn = this.heat = 0;
    this.ridden = false;
    if (this.checkpoint < 0) this.flight.reset(this.grid);
  }
}

const _dir = new Vector3(), _to = new Vector3(), _blow = { far: Infinity, velocity: new Vector3() };
const _still = { yaw: 0, moveX: 0, moveZ: 0 };
const _jammed = {};
