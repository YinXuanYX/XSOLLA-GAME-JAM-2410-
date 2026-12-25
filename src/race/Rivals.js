import * as THREE from 'three';
import { Avatar } from '../actors/Avatar.js';
import { strength } from '../actors/Trails.js';
import { bodyOf } from '../actors/bodies.js';
import { RopeSet } from '../game/effects.js';
import { cleanLook } from '../net/looks.js';
import { COLORS, FLAG, SEATS } from '../net/protocol.js';
import { setLightMaterial } from '../render/light.js';
import { Crowd } from './Crowd.js';
import { Motion, blankSample } from './motion.js';

const WHITE = new THREE.Color(1, 0.96, 0.9);
const FAR = 320, LEAVE = 1.1;
const LINES = 140;   // metres to see somebody's trails from
// Distance from the eye, triangle size in metres.
const DETAIL = [[120, 0.055], [30, 0.021], [10, 0.011]];
// On Low a pose lasts a little longer the smaller it is on the screen: [distance, seconds].
const HOLD = [[45, 0.05], [15, 0.025]], UNSEEN = 0.1;
const SIDES = ['left', 'right'];
const HIDDEN = new THREE.MeshBasicMaterial({ visible: false });
const _v = new THREE.Vector3(), _m = new THREE.Vector3(), _side = new THREE.Vector3();

export const colorOf = (player) => new THREE.Color(COLORS[player?.color]?.hex ?? COLORS[0].hex);

// Everybody else in the race: where they are, what they look like, and their name plates.
export class Rivals {
  // `trails` and `effects` are shared with the local racer.
  constructor({ scene, fx, trails, effects }) {
    Object.assign(this, { scene, fx, trails, effects });
    this.bodies = [];
    this.list = [];
    this.byId = new Map();
    this.shapes = new THREE.Group();
    scene.add(this.shapes);
    this.lines = new RopeSet(Array.from({ length: (SEATS - 1) * 2 }, (_, i) => SIDES[i % 2]), { shy: true });
    fx.add(this.lines.mesh);
    scene.add(this.lines.claws);
  }

  #body(i) {
    if (this.bodies[i]) return this.bodies[i];
    const avatar = new Avatar({ rival: true, trail: this.trails.tracks[i + 1] }), ropes = { left: this.lines.ropes[i * 2], right: this.lines.ropes[i * 2 + 1] };
    avatar.body.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    const body = this.bodies[i] = { avatar, ropes, hooks: { left: { active: false, anchor: new THREE.Vector3() }, right: { active: false, anchor: new THREE.Vector3() } } };
    if (this.quality) this.#quality(body);
    return body;
  }

  // Gives each player a body. Call it when a race loads: it builds what is missing.
  seat(players, me) {
    this.clear();
    players.filter((p) => p.id !== me && p.racing).slice(0, SEATS - 1).forEach((player, i) => {
      const body = this.#body(i), color = colorOf(player), now = blankSample();
      const rival = { id: player.id, team: player.team ?? null, player, track: i + 1, body, color, motion: new Motion(), now, position: now.position, velocity: now.velocity, s: 0, out: true, seen: false, gone: 0, flags: 0, skip: 0, spin: false };
      body.avatar.wear(cleanLook(player.look), player.color);
      body.avatar.setTeam(color);
      body.avatar.bodyMaterial.userData.uniforms.uAura.value = 1;
      if (body.avatar.vapour) this.fx.add(body.avatar.vapour.mesh);
      body.avatar.setVisible(false);
      this.list.push(rival);
      this.byId.set(rival.id, rival);
    });
    this.#place();
  }

  clear() {
    for (const { body: { avatar } } of this.list) {
      avatar.closeUp(false);
      this.#leave(avatar);
      avatar.vapour?.mesh.removeFromParent();
      avatar.trail.cut();
    }
    this.lines.reset();
    this.shapes.clear();
    this.crowd?.dispose();
    this.crowd = null;
    this.close = false;
    this.list = [];
    this.byId.clear();
  }

  // The podium is seen from close by, so everyone stands there in full.
  stage() {
    this.lines.reset();
    this.close = true;
    this.#place();
    for (const { body: { avatar } } of this.list) avatar.closeUp(true);
  }

  // Low draws everyone together, the other presets one by one.
  #place() {
    this.crowd?.dispose();
    this.crowd = null;
    this.shapes.clear();
    if (!this.list.length || !this.quality) return;
    const avatars = this.list.map((r) => r.body.avatar), together = this.quality.light && !this.close;
    for (const avatar of avatars) together ? this.#leave(avatar) : this.scene.add(avatar.object3D, avatar.scarf.mesh);
    if (!together) {
      // Nobody is in sight while a race loads. So every shape they can take on the way is built now, and goes to the graphics
      // card with the frame that is drawn behind the title card.
      if (!this.close) for (const cell of [0, ...DETAIL.map((d) => d[1])]) for (const whole of new Set(avatars.map((a) => bodyOf(a.look, cell)))) {
        const shape = new THREE.Mesh(whole, HIDDEN);
        shape.frustumCulled = shape.matrixAutoUpdate = false;
        this.shapes.add(shape);
      }
      return;
    }
    this.crowd = new Crowd(avatars, this.quality.flat);
    this.list.forEach((r, i) => { this.crowd.dress(i, r.body.avatar); this.crowd.pose(i, r.body.avatar); });
    this.scene.add(this.crowd.root);
  }

  #leave({ object3D, scarf }) { object3D.removeFromParent(); scarf.mesh.removeFromParent(); }

  drop(id) {
    const rival = this.byId.get(id);
    if (rival) rival.left = true;
  }

  setQuality(q) {
    this.quality = q;
    setLightMaterial(this.lines.claws, q);
    for (const body of this.bodies) this.#quality(body);
    this.#place();
  }

  #quality({ avatar }) {
    const q = this.quality;
    avatar.setQuality(q);
    for (const mesh of [avatar.body, avatar.scarf.mesh]) setLightMaterial(mesh, q);
    avatar.bodyMaterial.userData.uniforms.uDetail.value = q.detail;
  }

  push(snaps, now) {
    for (const snap of snaps) this.byId.get(snap.id)?.motion.push(snap, now);
  }

  // Moves everyone to the race clock `now`. Runs before the local racer steps, who may be hooked to one of them.
  move(dt, now) {
    for (const r of this.list) {
      const known = r.motion.sample(now, r.now, dt);
      r.s = r.now.s;
      r.before = r.flags;
      r.flags = r.now.flags;
      const finished = Boolean(r.flags & FLAG.finished), dead = Boolean(r.flags & FLAG.dead);
      r.gone = finished || r.left ? r.gone + dt : 0;
      r.out = !known || dead || finished || Boolean(r.left);
      r.shown = known && !dead && r.gone < LEAVE;
    }
  }

  // `upAt(s)` says which way is up along the course, for places where the world is turned over.
  draw(dt, camera, upAt = () => 1) {
    const { crowd } = this, eye = camera.position;
    crowd?.look(camera);
    this.list.forEach((r, i) => {
      const { avatar, ropes, hooks } = r.body, p = r.position, v = r.velocity;
      const far = p.distanceTo(eye), near = r.shown && far < FAR, over = upAt(r.s) < 0 ? 1 : 0;
      r.over = Math.abs(over - (r.over ?? over)) < 0.01 ? over : r.over + (over - r.over) * Math.min(1, dt * 6);
      if (r.seen && !r.shown && far < FAR) this.effects.spray(p, r.color, { count: 40, speed: 16, size: 0.26, life: 0.8, gravity: 5, carry: _v.copy(v).multiplyScalar(0.3) });
      for (const side of SIDES) {
        const h = hooks[side], was = h.active;
        h.active = near && Boolean(r.flags & FLAG[side]);
        h.anchor.copy(r.now[side]);
        if (h.active && !was) {
          ropes[side].attach(h.anchor);
          if (far < 160) this.effects.ring(h.anchor, r.color, 3.4, 0.3);
        }
      }
      if (near && !r.near) { avatar.reset(p, r.now.yaw); r.skip = 1; }
      r.near = near;
      avatar.setVisible(near, near && far < LINES);
      r.seen = r.shown;
      if (!near) { this.#trail(r, dt); for (const side of SIDES) { ropes[side].state = 'idle'; ropes[side].shown = false; } return; }
      if (!crowd) {
        const shape = bodyOf(avatar.look, DETAIL.find(([beyond]) => far > beyond)?.[1]);
        if (avatar.body.geometry !== shape) avatar.body.geometry = shape;
      }
      const seen = !crowd || crowd.sees(p);
      // Someone 150 m away does not need a fresh pose every frame.
      r.skip += dt;
      if (r.flags & FLAG.gale && !(r.before & FLAG.gale)) r.spin = true;
      if (r.skip > (crowd ? (seen ? HOLD.find(([beyond]) => far > beyond)?.[1] ?? 0 : UNSEEN) : far < 90 ? 0 : 0.03)) {
        avatar.update(r.skip, { position: p, velocity: v, yaw: r.now.yaw, hooks, grounded: Boolean(r.flags & FLAG.grounded), flow: r.now.flow, burst: Number(r.spin), over: r.over });
        crowd?.pose(i, avatar);
        r.skip = 0;
        r.spin = false;
      } else avatar.slide(p);
      this.#trail(r, dt);
      if (seen) crowd?.show(i, p, far);
      for (const side of SIDES) ropes[side].update(dt, avatar.getMuzzle(side, _m), hooks[side]);
      if (r.flags & FLAG.jam && Math.random() < dt * 30) this.effects.spray(p, WHITE, { count: 2, speed: 9, size: 0.12, life: 0.3, gravity: 0, carry: v });
    });
    crowd?.flush();
    this.lines.flush();
  }

  // It goes on from the boots. Too far off for a body, it starts where the racer is.
  #trail({ body: { avatar }, shown, near, position, velocity: v, now: { flow }, flags, over }, dt) {
    if (!shown) return avatar.trail.feed(dt, null);
    if (near) avatar.tread(_v, _side); else { _v.copy(position); _side.set(-v.z, 0, v.x).normalize(); }
    avatar.trail.feed(dt, _v, _side, v, strength(v.length(), flow, flags & FLAG.gale ? 1 : 0), over > 0.5 ? -1 : 1);
  }

  // Name plate positions in CSS pixels.
  tags(camera, width, height, { skip = null, most = Infinity } = {}) {
    const near = [...this.list].filter((r) => r.shown && r.id !== skip).sort((a, b) => a.position.distanceToSquared(camera.position) - b.position.distanceToSquared(camera.position)).slice(0, most);
    return this.list.map((r) => {
      const tag = r.tag ??= { id: r.id, x: 0, y: 0, distance: 0, on: false };
      tag.distance = r.position.distanceTo(camera.position);
      _v.copy(r.position).y += (1.9 + tag.distance * 0.012) * (r.over > 0.5 ? -1 : 1);
      _v.project(camera);
      tag.hit = performance.now() - (r.hitAt ?? -1e9) < 600;
      tag.on = near.includes(r) && _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05 && tag.distance > 4 && tag.distance < 700;
      tag.x = (_v.x * 0.5 + 0.5) * width;
      tag.y = (0.5 - _v.y * 0.5) * height;
      return tag;
    });
  }
}
