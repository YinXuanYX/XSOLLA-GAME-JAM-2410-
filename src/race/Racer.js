import { Vector3 } from 'three';
import { FLIGHT, FLOW } from '../core/constants.js';
import { SIDES } from '../core/flight.js';
import { ITEMS, JAM_SECONDS } from '../net/protocol.js';
import { Run } from '../game/run.js';
import { smoothstep } from '../core/noise.js';

const RIVAL_CONE = Math.cos((7 * Math.PI) / 180);
const RIVAL_RANGE = 95, TOW_SECONDS = 1.5, TOW_REST = 3;
const DRAFT = { near: 7, far: 55, wide: 7, warm: 0.35, flow: 0.10 };
const RELIC_REACH = 8.5;
const GALE = { seconds: 2, push: 42, over: 20 };
const WARD_SECONDS = 12;
const START = { early: -0.18, late: 0.22, boost: 26, over: 16 };

// A run flown against others. It adds the grid, rivals you can hook, slipstream and relics.
// Flight itself is untouched. The game and the server's bots both drive this class.
export class Racer extends Run {
  // rivals: [{ id, position: Vector3, velocity: Vector3, s, out }], kept up to date by the owner.
  constructor(level, { rivals = [], slot = 0 } = {}) {
    super(level);
    this.rivals = rivals;
    this.slot = slot;
    this.restart();
  }

  restart() {
    super.restart();
    if (this.slot === undefined) return;
    this.held = { left: false, right: false };
    this.grid = this.level.gridAt(this.slot);
    this.flight.reset(this.grid);
    this.state = 'grid';
    this.pressed = { left: null, right: null };
    this.sinceGo = 0;
    this.boon = 1;
    this.item = null;
    this.launched = this.primed = false;
    this.jam = this.gale = this.ward = this.draft = 0;
    this.tow = { left: null, right: null };
    this.rested = new Map();
    this.relics = new Uint8Array(this.level.relics.length);
  }

  // The start signal. A hook pressed right on it is a perfect start.
  begin() {
    if (this.state !== 'grid') return;
    this.state = 'running';
    this.emit('start');
    const best = Math.max(...SIDES.map((side) => this.pressed[side] ?? -Infinity));
    this.primed = best > START.early;
  }

  gain(amount) { super.gain(amount * (this.boon ?? 1)); }

  step(dt, input) {
    if (this.state === 'grid') return this.#wait(dt, input);
    if (this.state === 'finished') return this.#glide(dt);
    this.sinceGo += dt;
    this.jam = Math.max(0, this.jam - dt);
    this.ward = Math.max(0, this.ward - dt);
    if (input.item && this.item) this.#use();
    for (const side of SIDES) {
      const tow = this.tow[side], h = this.flight.hooks[side];
      if (!tow) continue;
      if (h.active) h.anchor.copy(tow.rival.position);
      if (!h.active || tow.rival.out || h.time > TOW_SECONDS || h.anchor.distanceTo(this.flight.position) < FLIGHT.LANTERN_PASS) this.#letGo(side, h.active);
    }
    const jammed = this.jam > 0, { chain } = this;
    super.step(dt, jammed ? Object.assign(_jammed, input, { left: false, right: false, burst: false }) : input);
    this.#claim(chain);
    if (this.state !== 'running') return;
    this.#blow(dt);
    this.#draft(dt);
    this.#collect();
  }

  // On the grid only gravity acts. Presses are remembered so an early one counts from the signal.
  #wait(dt, input) {
    this.clock += dt;
    for (const side of SIDES) this.pressed[side] = input[side] ? (this.pressed[side] ?? 0) - dt : null;
    this.flight.step(dt, _still);
  }

  // Past the line you sail on and slow down.
  #glide(dt) {
    const { flight } = this;
    this.clock += dt;
    flight.velocity.multiplyScalar(Math.exp(-0.7 * dt)).y += FLIGHT.GRAVITY * 0.85 * dt;
    flight.step(dt, _still);
  }

  // Reads the hooks fired in this step: tows, and the perfect start.
  #claim(chain) {
    for (const e of this.events) {
      if (e.type !== 'hook' || e.seen) continue;
      e.seen = true;
      const t = this.targets[e.side];
      if (t.kind === 'rival') {
        this.tow[e.side] = { rival: t.rival };
        e.rival = t.rival.id;
        this.chain = chain; // hooking a rival keeps the rhythm going
        this.gain(FLOW.SYNC);
        this.emit('tow', { rival: t.rival.id });
      }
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
    const { rival } = this.tow[side], { flight } = this;
    this.tow[side] = null;
    this.rested.set(rival.id, this.clock);
    if (!active) return;
    flight.release(side);
    flight.boost(_dir.copy(flight.velocity).normalize(), 10, 9);
    this.emit('release', { side, speed: flight.speed });
    this.emit('slingshot', { rival: rival.id });
  }

  aimAt(eye, aim) {
    super.aimAt(eye, aim);
    if (this.state !== 'running') return;
    const p = this.flight.position;
    let best = null, top = RIVAL_CONE;
    for (const rival of this.rivals) {
      if (rival.out || this.clock - (this.rested.get(rival.id) ?? -9) < TOW_REST) continue;
      const far = rival.position.distanceTo(p);
      if (far > RIVAL_RANGE || far < FLIGHT.LANTERN_PASS + 6) continue;
      const cos = _dir.subVectors(rival.position, eye).normalize().dot(aim);
      if (cos <= top || this.level.solids.blocked(p, rival.position, 4)) continue;
      top = cos;
      best = rival;
    }
    if (!best) return;
    // Lanterns win unless you point more squarely at the rival.
    const score = (top - RIVAL_CONE) / (1 - RIVAL_CONE);
    for (const side of SIDES) {
      const t = this.targets[side];
      if (this.tow[side] || (t.kind === 'lantern' && t.score > score)) continue;
      Object.assign(t, { kind: 'rival', rival: best, lantern: null, score, distance: best.position.distanceTo(p) });
      t.point.copy(best.position);
      t.normal.set(0, 1, 0);
    }
  }

  #blow(dt) {
    if (!(this.gale > 0)) return;
    this.gale -= dt;
    const { flight, level } = this;
    level.track.tangent(this.s + 10, _dir).lerp(_to.copy(flight.velocity).normalize(), 0.6).normalize();
    flight.velocity.addScaledVector(_dir, GALE.push * dt);
    flight.velocity.y += FLIGHT.GRAVITY * 0.6 * dt;
    flight.overdrive = Math.max(flight.overdrive, GALE.over);
  }

  // Flying in someone's wake fills Flow. It never changes your speed by itself.
  #draft(dt) {
    const { flight } = this, v = flight.velocity, speed = v.length();
    let inWake = false;
    if (speed > 40) {
      _dir.copy(v).multiplyScalar(1 / speed);
      for (const rival of this.rivals) {
        if (rival.out) continue;
        const ahead = _to.subVectors(rival.position, flight.position).dot(_dir);
        if (ahead < DRAFT.near || ahead > DRAFT.far) continue;
        if (_to.addScaledVector(_dir, -ahead).length() < DRAFT.wide * smoothstep(0, 1, 1.2 - ahead / DRAFT.far)) { inWake = true; break; }
      }
    }
    const before = this.draft;
    this.draft = inWake ? Math.min(1, before + dt / DRAFT.warm) : Math.max(0, before - dt * 2);
    if (this.draft === 1) {
      this.gain(DRAFT.flow * dt);
      if (before < 1) this.emit('draft');
    }
  }

  #collect() {
    if (this.item) return;
    this.level.relics.forEach((r, i) => {
      if (this.relics[i] || Math.abs(r.s - this.s) > 30) return;
      if (r.position.distanceToSquared(this.flight.position) > RELIC_REACH * RELIC_REACH) return;
      this.relics[i] = 1;
      this.item = 'rolling';
      this.emit('relic', { index: i, position: r.position });
    });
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
    if (kind === 'gale') this.gale = GALE.seconds;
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
    this.gale = 0;
    this.flow *= 0.5;
    this.chain = 0;
    this.emit('struck', { kind, from });
    return true;
  }

  respawn() {
    super.respawn();
    if (this.checkpoint < 0) this.flight.reset(this.grid);
  }
}

const _dir = new Vector3(), _to = new Vector3();
const _still = { yaw: 0, moveX: 0, moveZ: 0 };
const _jammed = {};
