import * as THREE from 'three';
import { Avatar } from '../actors/Avatar.js';
import { courierGeometry } from '../actors/courier.js';
import { Rope } from '../game/effects.js';
import { COLORS, FLAG, SEATS } from '../net/protocol.js';
import { setLightMaterial } from '../render/light.js';
import { simplify } from '../world/batches.js';
import { Motion, blankSample } from './motion.js';

const WHITE = new THREE.Color(1, 0.96, 0.9);
const FAR = 320, LEAVE = 1.1;
// Distance from the eye, triangle size in metres.
const DETAIL = [[120, 0.055], [30, 0.021]];
const _v = new THREE.Vector3(), _m = new THREE.Vector3();

export const colorOf = (player) => new THREE.Color(COLORS[player?.color]?.hex ?? COLORS[0].hex);

// Everybody else in the race: where they are, what they look like, and their name plates.
export class Rivals {
  // `wakes` and `effects` are shared with the local racer.
  constructor({ scene, fx, wakes, effects }) {
    Object.assign(this, { scene, fx, wakes, effects });
    this.bodies = [];
    this.list = [];
    this.byId = new Map();
  }

  #body(i) {
    if (this.bodies[i]) return this.bodies[i];
    const avatar = new Avatar(), ropes = { left: new Rope('left', { shy: true }), right: new Rope('right', { shy: true }) };
    avatar.body.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    avatar.trails.mesh.visible = false;
    const body = this.bodies[i] = { avatar, ropes, hooks: { left: { active: false, anchor: new THREE.Vector3() }, right: { active: false, anchor: new THREE.Vector3() } } };
    if (this.quality) this.#quality(body);
    return body;
  }

  // Gives each player a body. Call it when a race loads: it builds what is missing.
  seat(players, me) {
    this.clear();
    players.filter((p) => p.id !== me && p.racing).slice(0, SEATS - 1).forEach((player, i) => {
      const body = this.#body(i), color = colorOf(player), now = blankSample();
      const rival = { id: player.id, player, track: i + 1, body, color, motion: new Motion(), now, position: now.position, velocity: now.velocity, s: 0, out: true, seen: false, gone: 0, flags: 0, skip: 0 };
      body.avatar.setTeam(color);
      body.avatar.bodyMaterial.userData.uniforms.uAura.value = 1;
      this.wakes.reset(rival.track, color);
      for (const rope of Object.values(body.ropes)) { rope.state = 'idle'; this.fx.add(rope.mesh); this.scene.add(rope.claw); }
      this.scene.add(body.avatar.object3D, body.avatar.scarf.mesh);
      body.avatar.setVisible(false);
      this.list.push(rival);
      this.byId.set(rival.id, rival);
    });
  }

  clear() {
    for (const { body, track } of this.list) {
      for (const node of [body.avatar.object3D, body.avatar.scarf.mesh, body.ropes.left.mesh, body.ropes.right.mesh, body.ropes.left.claw, body.ropes.right.claw]) node.removeFromParent();
      this.wakes.reset(track);
    }
    this.list = [];
    this.byId.clear();
  }

  drop(id) {
    const rival = this.byId.get(id);
    if (rival) rival.left = true;
  }

  setQuality(q) {
    this.quality = q;
    for (const body of this.bodies) this.#quality(body);
  }

  #quality({ avatar, ropes }) {
    const q = this.quality;
    avatar.setQuality(q);
    for (const mesh of [avatar.body, avatar.scarf.mesh, ropes.left.claw, ropes.right.claw]) setLightMaterial(mesh, q);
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

  draw(dt, eye) {
    for (const r of this.list) {
      const { avatar, ropes, hooks } = r.body, p = r.position, v = r.velocity;
      const far = p.distanceTo(eye), near = r.shown && far < FAR;
      if (r.seen && !r.shown && far < FAR) this.effects.spray(p, r.color, { count: 40, speed: 16, size: 0.26, life: 0.8, gravity: 5, carry: _v.copy(v).multiplyScalar(0.3) });
      for (const side of ['left', 'right']) {
        const h = hooks[side], was = h.active;
        h.active = near && Boolean(r.flags & FLAG[side]);
        h.anchor.copy(r.now[side]);
        if (h.active && !was) {
          ropes[side].attach(h.anchor);
          if (far < 160) this.effects.ring(h.anchor, r.color, 3.4, 0.3);
        }
      }
      if (near && !r.near) avatar.reset(p, r.now.yaw);
      r.near = near;
      avatar.setVisible(near);
      avatar.trails.mesh.visible = false;
      this.wakes.feed(r.track, dt, r.shown ? _v.copy(p).setY(p.y + 0.1) : null, v.length());
      r.seen = r.shown;
      if (!near) { for (const rope of Object.values(ropes)) { rope.state = 'idle'; rope.update(0, p, hooks.left, eye); } continue; }
      if (!this.quality?.light) {
        const cell = DETAIL.find(([beyond]) => far > beyond)?.[1];
        const shape = cell ? simplify(courierGeometry(), cell) : courierGeometry();
        if (avatar.body.geometry !== shape) avatar.body.geometry = shape;
      }
      // Someone 150 m away does not need a fresh pose every frame.
      r.skip += dt;
      if (far < 90 || r.skip > 0.03) {
        const gale = r.flags & FLAG.gale && !(r.before & FLAG.gale);
        avatar.update(r.skip, { position: p, velocity: v, yaw: r.now.yaw, hooks, grounded: Boolean(r.flags & FLAG.grounded), flow: r.now.flow, burst: gale ? 1 : 0 });
        r.skip = 0;
      } else { avatar.object3D.position.copy(p); avatar.scarf.mesh.position.copy(p); }
      for (const side of ['left', 'right']) ropes[side].update(dt, avatar.getMuzzle(side, _m), hooks[side], eye);
      if (r.flags & FLAG.jam && Math.random() < dt * 30) this.effects.spray(p, WHITE, { count: 2, speed: 9, size: 0.12, life: 0.3, gravity: 0, carry: v });
    }
  }

  // Name plate positions in CSS pixels.
  tags(camera, width, height, { skip = null, most = Infinity } = {}) {
    const near = [...this.list].filter((r) => r.shown && r.id !== skip).sort((a, b) => a.position.distanceToSquared(camera.position) - b.position.distanceToSquared(camera.position)).slice(0, most);
    return this.list.map((r) => {
      const tag = r.tag ??= { id: r.id, x: 0, y: 0, distance: 0, on: false };
      tag.distance = r.position.distanceTo(camera.position);
      _v.copy(r.position).y += 1.9 + tag.distance * 0.012;
      _v.project(camera);
      tag.hit = performance.now() - (r.hitAt ?? -1e9) < 600;
      tag.on = near.includes(r) && _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05 && tag.distance > 4 && tag.distance < 700;
      tag.x = (_v.x * 0.5 + 0.5) * width;
      tag.y = (0.5 - _v.y * 0.5) * height;
      return tag;
    });
  }
}
