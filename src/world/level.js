import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { mergeSetpieces } from './setpiece-prefabs.js';
import { Solids } from '../core/solids.js';
import { DEATH_Y, FLIGHT } from '../core/constants.js';
import { rng } from '../core/noise.js';
import { Track } from './track.js';
import { prefab, registerPrefab } from './prefabs.js';
import { rockArch, tunnel } from './shapes.js';
import { raiseSigns } from './signs.js';
import { raiseWaymarks } from './waymarks/index.js';

registerPrefab('archStorm', () => {
  const geometry = rockArch({ seed: 9, span: 60, rise: 42, thick: 9 });
  return { meshes: [{ kind: 'basaltRock', geometry }], geometry };
});

mergeSetpieces();

export const matrixOf = (position, yaw = 0, tilt = 0, scale = 1, pitch = 0) => new Matrix4().compose(
  position, new Quaternion().setFromEuler(new Euler(pitch, yaw, tilt, 'YXZ')), new Vector3(scale, scale, scale));

// Turns course data into solids, lanterns, gates and motes. No rendering in here.
export class Level {
  constructor(course, baked = null, { props = true, waymarks = props } = {}) {
    this.course = course;
    this.endless = course.endless;
    this.track = this.course.track ?? new Track(this.course.path);
    this.solids = new Solids();
    this.placements = [];
    this.spawn = this.track.at(0).clone().setY(this.track.at(0).y - 0.4);
    this.spawnYaw = this.track.yaw(20);
    this.currents = this.course.currents ?? [];
    this.hints = this.course.hints ?? [];
    // How far down the line markers show. A course that crosses over itself keeps this short.
    this.sight = this.course.sight ?? Infinity;
    this.deathY = this.course.deathY ?? DEATH_Y;
    // Which way is up at distance s: -1 inside a turnover.
    this.upAt = (s) => (this.course.turnovers?.some((z) => s >= z.from && s < z.to) ? -1 : 1);
    this.fall = this.course.fall ?? Infinity;   // metres under the line that end a run, for a course with no one floor
    this.motes = [];
    this.line = null;
    if (baked) this.#index(baked.line);
    this.#gates();
    this.#lanterns();
    this.signs = [];
    if (props) for (const piece of this.furnishing()) void piece;
    // Kept apart from the placements, because maps with their own renderer read those.
    this.waymarks = waymarks ? raiseWaymarks(this) : [];
    if (baked) this.#sowMotes();
    this.relics = this.#relics();
    // Dials that hang off the line: { s, r, u, radius, to }. You go in along the course there and come out at `to`.
    this.dials = (this.course.dials ?? []).map((d) => ({ radius: 9, ...d, position: this.track.place(d.s, d.r, d.u).clone(), normal: this.track.tangent(d.s).clone() }));
    // What makes a race map its own: things to be thrown by, to hitch a ride on, and to skim.
    this.pads = (this.course.pads ?? []).map((p) => ({ radius: 9, kick: 18, lift: 0, ...p, position: p.world ? new Vector3(...p.world) : this.flown(p.s).clone().addScaledVector(this.track.right(p.s, _a), p.r ?? 0).add(_b.set(0, p.u ?? 0, 0)) }));
    this.rides = this.course.rides ?? [];
    this.skim = this.course.skim ?? null;
    this.waves = this.course.waves ?? [];
    this.slaps = this.course.slaps ?? [];
  }

  // Puts up all that stands on the course, one piece at a time. A level made without `props` can still have them this way, by
  // whoever builds it while the game goes on.
  *furnishing() {
    for (const p of this.course.props) { this.#prop(p); yield; }
    this.signs = raiseSigns(this);
  }

  // Start line for races: two rows of four, the front row level with the solo spawn.
  gridAt(slot, out = new Vector3()) {
    const lane = [-1, 1, -3, 3][slot % 4] * 2.6;
    out.copy(this.spawn).addScaledVector(this.track.right(0, _a), lane);
    return out.addScaledVector(this.track.tangent(0, _b).setY(0).normalize(), slot < 4 ? 0 : -6);
  }

  // Rows of three relics across the flown line. Only races use them.
  #relics() {
    const rows = this.course.relics ?? Array.from({ length: Math.max(0, Math.floor((this.track.length - 560) / 430)) }, (_, i) => 340 + i * 430);
    return rows.flatMap((s) => [-1, 0, 1].map((lane) => ({
      s, position: this.flown(s).clone().addScaledVector(this.track.right(s, _a), lane * 8),
    })));
  }

  // Files the flown line by distance along the track.
  #index(points) {
    this.line = points.map((p) => new Vector3(...p));
    this.lineS = [];
    let hint = 0;
    for (const p of this.line) this.lineS.push((hint = this.track.project(p, hint)));
  }

  // Where a clean run actually is at distance s, or the drawn path before anything is baked.
  flown(s, out = new Vector3()) {
    if (!this.line) return this.track.at(s, out);
    let lo = 0, hi = this.lineS.length - 1;
    while (lo < hi - 1) { const m = (lo + hi) >> 1; this.lineS[m] <= s ? (lo = m) : (hi = m); }
    const a = this.lineS[lo], b = this.lineS[hi];
    if (this.track.leaps.some((l) => l.s >= a && l.s < b)) return this.track.at(s, out);
    return out.lerpVectors(this.line[lo], this.line[hi], b > a ? Math.min(1, Math.max(0, (s - a) / (b - a))) : 0);
  }

  #gates() {
    this.gates = this.course.gates.map((g) => {
      const s = g.s < 0 ? this.track.length + g.s : g.s;
      const at = ({ r = 0, u = 0, radius = 14 }) => ({ radius, position: this.flown(s).clone().addScaledVector(this.track.right(s, _a), r).add(_b.set(0, u, 0)) });
      // `also` lists more rings at the same distance, for a route that parts there. Any of them counts.
      return { s, finish: Boolean(g.finish), ...at(g), also: (g.also ?? []).map(at), normal: this.track.tangent(s).clone() };
    });
  }

  #lanterns() {
    const center = new Vector3(), right = new Vector3();
    this.lanterns = this.course.lanterns.map((l, index) => {
      const sign = l.side === 'left' ? -1 : 1;
      let r = (l.r ?? 11) * sign;
      if (l.inward) {
        // On a climb around something, both colours lean to the inside so the pull bends you round.
        this.track.at(l.s, center);
        this.track.right(l.s, right);
        const a = this.track.at(l.s - 30), b = this.track.at(l.s + 30);
        const bend = a.add(b).multiplyScalar(0.5).sub(center).dot(right);
        r = Math.sign(bend || 1) * 9 + sign * 6;
      }
      // A swing hangs in the middle of the circle it whirls you round, from `s` to `to`. `until` is the last place from
      // which a lantern is still worth going for. `reach` is how far a hook flies to it: a wide circle needs a longer rope.
      if (l.swing) return { index, s: l.s, to: l.to, until: l.to - 80, side: 'both', swing: l.swing, reach: l.swing.reach ?? FLIGHT.LANTERN_RANGE, home: new Vector3(...l.swing.center), sway: 0, position: new Vector3() };
      return { index, s: l.s, to: l.s, until: l.s, side: l.side, reach: FLIGHT.LANTERN_RANGE, low: Boolean(l.low), home: l.home ? new Vector3(...l.home) : this.track.place(l.s, r, (l.u ?? 15) * this.upAt(l.s)).clone(), sway: l.sway ?? 0, position: new Vector3() };
    });
  }

  // Current position of a lantern. Drifting ones follow a slow figure of eight.
  lanternAt(l, clock) {
    l.position.copy(l.home);
    if (l.sway) {
      l.position.x += Math.sin(clock * 0.9 + l.index * 1.7) * l.sway;
      l.position.y += Math.sin(clock * 1.8 + l.index) * l.sway * 0.4;
    }
    return l.position;
  }

  // A swing holds on to something big, which its map draws. Its lantern floats in front of that, `lamp` metres from the middle,
  // on the side of whoever is at `p`. That is what people see there is to hook, so it is what a rope needs a clear way to.
  lampOf({ home, swing: { body, lamp = body * 1.5 + 4 } }, p, out) {
    out.subVectors(p, home).setY(0);
    return out.multiplyScalar(lamp / Math.max(1, out.length())).add(home);
  }

  lanternsNear(s) {
    const list = this.lanterns, out = this._near ??= [];
    out.length = 0;
    for (const l of list) if (l.to > s - 40 && l.s < s + l.reach + 40) out.push(l);
    return out;
  }

  #prop([name, s, r, u, o = {}]) {
    let position, yaw = o.yaw ?? 0;
    if (o.world) position = new Vector3(...o.world);
    else {
      position = this.track.place(s, r, u).clone();
      yaw += this.track.yaw(s);
      if (o.ahead) position.addScaledVector(this.track.tangent(s, _b).setY(0).normalize(), o.ahead);
      // Arches and gateways the player flies through are centred on the flown line.
      if (r === 0 && (o.frame ?? FRAMES.test(name)) && s > 60) position.add(_a.subVectors(this.flown(s), this.track.at(s)));
    }
    if (o.tunnel) {
      this.dig(name, o.tunnel);
      position = new Vector3();
      yaw = 0;
    }
    // Briars never sit right after a checkpoint or on the side the next lantern pulls you to.
    if (prefab(name).lethal) {
      if (this.gates.some((g) => s > g.s - 25 && s < g.s + 120)) return;
      const next = this.lanterns.find((l) => l.s > s - 20);
      if (next && Math.sign(r) === (next.side === 'left' ? -1 : 1)) position.addScaledVector(this.track.right(s, _b), -2 * r);
      r = _b.subVectors(position, this.track.at(s, _a)).dot(this.track.right(s, _a)) || r;
    }
    if (this.line && Math.abs(r) > 8 && !o.fixed) this.#clear(name, position, yaw, o, r, s);
    this.place(name, position, yaw, o.tilt ?? 0, o.scale ?? 1, o);
  }

  dig(name, [from, to]) {
    const points = [];
    for (let k = from; k <= to + 1; k += 26) points.push(this.flown(k).clone().lerp(this.track.at(k), 0.4).toArray());
    registerPrefab(name, () => {
      const geometry = tunnel({ seed: 3, points, radius: 25 });
      return { meshes: [{ kind: 'cave', geometry }], geometry };
    });
  }

  // How things are at distance `s`. The same all the way, except in a chase, which goes through many maps.
  lost(s, p) { return p.y < this.deathY; }
  gravityAt() { return this.course.gravity ?? 1; }
  paceAt() { return 1; }
  // Whether what hangs at one distance is out of sight from another. Beyond a leap lies another place, which you only get
  // to by leaping, so nothing there may show the way.
  hidden(s, from) { return this.track.leaps.some((l) => (s > l.s) !== (from > l.s)); }
  enter() {}

  // Slides a prop sideways until the flown line has room to breathe past it.
  #clear(name, position, yaw, o, r, s) {
    const p = prefab(name), scale = o.scale ?? 1, reach = p.geometry.boundingSphere.radius * scale + 12;
    const want = p.clearance ?? (p.lethal ? 11 : /basalt|airship/.test(name) ? 19 : CLEARANCE), push = this.track.right(s, new Vector3()).multiplyScalar(Math.sign(r) * 3);
    const center = new Vector3();
    const range2 = (reach + 60) ** 2;
    const near = this.line.filter((q) => (q.x - position.x) ** 2 + (q.z - position.z) ** 2 < range2);
    if (!p.bvh) p.bvh = new MeshBVH(p.geometry, { maxLeafTris: 6 });
    for (let tries = 0; tries < 24; tries++) {
      const inverse = matrixOf(position, yaw, o.tilt ?? 0, scale).invert();
      center.copy(p.geometry.boundingSphere.center).applyMatrix4(matrixOf(position, yaw, o.tilt ?? 0, scale));
      const tight = near.some((q) => {
          if (q.distanceToSquared(center) > reach * reach) return false;
        const hit = p.bvh.closestPointToPoint(_a.copy(q).applyMatrix4(inverse), _hit, 0, want / scale);
        return Boolean(hit);
      });
      if (!tight) return;
      position.add(push);
    }
  }

  place(...piece) {
    const placement = this.piece(...piece);
    this.placements.push(placement);
    return placement;
  }

  piece(name, position, yaw = 0, tilt = 0, scale = 1, options = {}) {
    const p = prefab(name);
    const matrix = matrixOf(position, yaw, tilt, scale, options.pitch);
    const item = this.solids.add(p, matrix);
    return { name, prefab: p, matrix, scale, options, item, position: position.clone(), yaw };
  }

  // Motes sit on the flown line, so they always point the right way.
  #sowMotes() {
    const { line, lineS } = this, r = rng(7);
    let group = 0, gap = 0;
    for (let i = 1; i < line.length; i++) {
      if (gap-- > 0) continue;
      const s = lineS[i];
      if (s < 40 || s > this.track.length - 40) continue;
      if (this.gates.some((g) => Math.abs(g.s - s) < 9)) continue;
      this.motes.push({ s, position: line[i].clone() });
      if (++group >= 6) { group = 0; gap = 4 + Math.floor(r() * 5); }
    }
  }
}

const FRAMES = /arch/i;
const CLEARANCE = 9;
const _a = new Vector3(), _b = new Vector3();
const _hit = { point: new Vector3(), distance: 0, faceIndex: 0 };
