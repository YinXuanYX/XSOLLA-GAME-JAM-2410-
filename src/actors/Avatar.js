import * as THREE from 'three';
import { NOBODY, bodyOf } from './bodies.js';
import { createSkeleton, rigUp, PELVIS_Y, SHOULDER, ELBOW_Y, WRIST_Y, HIP, KNEE_Y, ANKLE_Y } from './skeleton.js';
import { createBodyMaterial, createClothMaterial, createGhostDepthMaterial, createGhostMaterial } from './materials.js';
import { ACCENT } from './paint.js';
import { LIVERIES, inRace } from './skins.js';
import { MODELS } from './models/index.js';
import { Moves } from './moves.js';
import { SCARVES, VAPOURS, cleanLook, outfitOf, vapourOf } from '../net/looks.js';
import { COLORS } from '../net/protocol.js';
import { Scarf } from './Scarf.js';
import { AirTrails } from './AirTrails.js';
import { CH, CHANNELS, HOVERS, POSES, STANCES, mixPose, springPose } from './poses.js';
import { solveLimb } from './limbs.js';

const { clamp, smoothstep, lerp } = THREE.MathUtils;
const PI = Math.PI;
const TAU = PI * 2;
const SUBSTEP = 1 / 120;
// The pelvis sits on the physics centre, so the soles rest this far below it.
const FOOT_DROP = PELVIS_Y;
const UPPER = SHOULDER[1] - ELBOW_Y;
const FORE = ELBOW_Y - WRIST_Y;
const THIGH = HIP[1] - KNEE_Y;
const SHIN = KNEE_Y - ANKLE_Y;
const ARM = UPPER + FORE;
const SIDES = ['L', 'R'];
const MUZZLE = new THREE.Vector3(0.07, -0.256, 0);
const SCARF_ROOT = new THREE.Vector3(0.045, 0.262, 0.112);
// Head, upper back with the pack, pelvis: [bone, x, y, z, radius].
const BUMPERS = [['head', 0, 0.115, 0, 0.17], ['chest', 0, 0.05, 0.075, 0.185], ['hips', 0, -0.02, 0.02, 0.18]];
const TAIL_FREQ = [12, 9.5, 8];
const TAIL_SHARE = [0.42, 0.33, 0.25];
const HOOK_POLE = new THREE.Vector3(0.75, -0.65, 0.05);
const NO_HOOK = { active: false, anchor: new THREE.Vector3() };
const NO_HOOKS = { left: NO_HOOK, right: NO_HOOK };

const wrap = (a) => a - TAU * Math.floor((a + PI) / TAU);

/** One damped spring value. */
class Spring {
  constructor(freq, damp) {
    this.freq = freq;
    this.damp = damp;
    this.x = 0;
    this.v = 0;
  }

  step(target, h) {
    this.v += (this.freq * this.freq * (target - this.x) - 2 * this.damp * this.freq * this.v) * h;
    this.x += this.v * h;
  }

  set(x) {
    this.x = x;
    this.v = 0;
  }
}

// A courier has no body before the first wear(), so that nobody waits for one that is taken off at once.
export class Avatar {
  // trail: the track in Trails that shows what this courier leaves behind. Whoever moves the courier feeds it.
  constructor({ ghost = false, rival = false, trail = null } = {}) {
    this.ghost = ghost;
    this.rival = rival;
    this.trail = trail;
    if (trail) trail.other = rival;
    this.object3D = new THREE.Group();
    this.object3D.name = ghost ? 'courier-ghost' : 'courier';
    const { bones, skeleton } = createSkeleton();
    this.bones = bones;
    this.look = cleanLook();
    this.dressed = false;
    this.own = this.team = null;
    this.cell = 0;
    this.near = false;
    this.bodyMaterial = ghost ? createGhostMaterial() : createBodyMaterial();
    this.clothMaterial = ghost ? this.bodyMaterial : createClothMaterial();
    this.body = new THREE.SkinnedMesh(NOBODY, this.bodyMaterial);
    // Only the order of drawing asks for it, and working it out would move every point by its bones.
    this.body.boundingSphere = NOBODY.boundingSphere;
    // The bones stand outside the scene, so a frame works them out once and the renderer never walks them.
    this.rig = new THREE.Group();
    this.stand = new THREE.Group();
    this.stand.position.y = -PELVIS_Y;
    this.rig.add(this.stand.add(bones.hips));
    this.bone = skeleton.bones;
    this.skeleton = skeleton;
    this.moves = new Moves(bones);
    this.#fit();
    this.body.bind(skeleton, new THREE.Matrix4());
    this.body.frustumCulled = false;
    this.body.castShadow = !ghost;
    this.body.receiveShadow = !ghost;
    this.body.position.y = -PELVIS_Y;
    this.object3D.add(this.body);
    if (ghost) {
      const depth = new THREE.SkinnedMesh(this.body.geometry, createGhostDepthMaterial());
      depth.bind(skeleton, new THREE.Matrix4());
      depth.position.copy(this.body.position);
      depth.frustumCulled = false;
      depth.renderOrder = 1;
      depth.boundingSphere = NOBODY.boundingSphere;
      this.body.renderOrder = 2;
      this.object3D.add(depth);
    }

    this.scarf = new Scarf(this.clothMaterial, ghost ? { segments: 14, cheap: true } : {});
    if (ghost) this.scarf.mesh.renderOrder = 2;
    this.vapour = ghost || rival ? null : new AirTrails();
    this.worldObjects = this.vapour ? [this.scarf.mesh, this.vapour.mesh] : [this.scarf.mesh];

    this.time = 0;
    this.pose = new Float32Array(CHANNELS);
    this.poseVel = new Float32Array(CHANNELS);
    this.target = new Float32Array(CHANNELS);

    this.heading = new Spring(9, 0.9);
    this.lean = new Spring(7.5, 0.82);
    this.bank = new Spring(7, 0.7);
    this.spin = new Spring(11.5, 1);
    this.spinGoal = 0;
    this.kick = [new Spring(16, 0.5), new Spring(16, 0.5)];
    this.aim = [0, 0];
    this.reach = [new THREE.Vector3(-0.2, 0.5, -1), new THREE.Vector3(0.2, 0.5, -1)];
    this.wasActive = [false, false];
    this.elbows = [new THREE.Vector3(), new THREE.Vector3()];
    this.elbowEase = 1;

    this.ground = 0;
    this.cheer = 0;
    this.stride = 0;
    this.prevBurst = 0;
    this.lastVelocity = new THREE.Vector3();
    this.accel = new THREE.Vector3();
    this.primed = false;

    this.tails = [];
    for (const s of SIDES) {
      for (let c = 0; c < 2; c++) {
        TAIL_FREQ.forEach((f, r) => this.tails.push({
          bone: bones[`tail${c}${r}${s}`],
          share: TAIL_SHARE[r],
          lag: r * 0.9 + c * 1.7 + (s === 'R' ? 2.1 : 0),
          lift: new Spring(f, 0.42),
          side: new Spring(f, 0.5),
        }));
      }
    }
    this.limbs = SIDES.map((s) => ({
      clav: bones[`clav${s}`], pad: bones[`pad${s}`], upper: bones[`upper${s}`], fore: bones[`fore${s}`], hand: bones[`hand${s}`], grip: bones[`grip${s}`],
      thigh: bones[`thigh${s}`], shin: bones[`shin${s}`], foot: bones[`foot${s}`],
    }));
    // Per-frame motion summary, filled by simulate().
    this.m = { flat: 0, speed: 0, drop: 0, rise: 0, fast: 0, hooked: 0, crouch: 0, forwardAccel: 0, rightAccel: 0 };
    this.anchors = [new THREE.Vector3(), new THREE.Vector3()];
    this.wrists = [new THREE.Vector3(), new THREE.Vector3()];
    this.right = new THREE.Vector3(1, 0, 0);

    this.reset(new THREE.Vector3(), 0);
  }

  setQuality(q) {
    const segments = !q.light ? 0 : q.flat ? 6 : 10;
    this.light = q.light;
    this.cell = !q.light ? 0 : q.flat ? 0.038 : 0.019;
    this.#shape();
    // Coat tails hang still on Low.
    this.#hang();
    this.scarves ??= new Map([[0, this.scarf]]);
    if (!this.scarves.has(segments)) this.scarves.set(segments, new Scarf(this.clothMaterial, { segments, cheap: true, coarse: this.rival }));
    const scarf = this.scarves.get(segments);
    if (scarf === this.scarf) return;
    const old = this.scarf.mesh;
    this.scarf = scarf;
    scarf.mesh.position.copy(old.position);
    scarf.mesh.visible = old.visible;
    scarf.mesh.renderOrder = old.renderOrder;
    scarf.reset(this.anchors, this.heading.x);
    scarf.skin(this.anchors);
    old.parent?.add(scarf.mesh);
    old.removeFromParent();
    this.worldObjects[0] = scarf.mesh;
  }

  reset(position, yaw) {
    this.heading.set(yaw);
    this.lean.set(0);
    this.bank.set(0);
    this.spin.set(0);
    this.spinGoal = 0;
    this.prevBurst = 0;
    this.ground = 1;
    this.primed = false;
    this.lastVelocity.set(0, 0, 0);
    this.accel.set(0, 0, 0);
    this.m.hooked = 0;
    for (let i = 0; i < 2; i++) {
      this.kick[i].set(0);
      this.aim[i] = 0;
      this.wasActive[i] = false;
    }
    for (const t of this.tails) {
      t.lift.set(0);
      t.side.set(0);
    }
    this.pose.set(this.stance);
    this.poseVel.fill(0);
    this.moves.reset();
    this.object3D.position.copy(position);
    this.elbowEase = 1;
    this.applyPose(NO_HOOKS);
    this.locate();
    this.scarf.reset(this.anchors, yaw);
    this.scarf.mesh.position.copy(position);
    this.scarf.skin(this.anchors);
    this.vapour?.reset(this.wrists[0], this.wrists[1]);
  }

  /** Puts on a look from cleanLook. `color` is an index into COLORS, worn on the accents and the scarf of a look without `duo`. */
  wear(look, color = 0) {
    const other = outfitOf(look.skin) !== outfitOf(this.look.skin);
    this.look = look;
    this.dressed = true;
    if (other) { this.#fit(); this.applyPose(NO_HOOKS); }
    this.own = look.duo ? null : new THREE.Color(COLORS[color]?.hex ?? COLORS[0].hex);
    this.#shape();
    // A ghost is only an outline, so there is nothing to dye.
    if (this.ghost) return;
    this.clothMaterial.userData.uniforms.uWeave.value = SCARVES.findIndex((s) => s.id === look.scarf);
    const vapour = vapourOf(look);
    // A rival leaves a boot trail already, so they only get wrist lines when they wear more than vapour.
    if (this.rival) this.vapour = vapour === VAPOURS[0].id ? null : (this.lines ??= new AirTrails());
    this.vapour?.wear(vapour);
    this.#tint();
  }

  /** Whether it has the body of this look already, so that wear() only has to dye it. */
  fits({ skin, crest }) { return this.dressed && crest === this.look.crest && outfitOf(skin) === outfitOf(this.look.skin); }

  /** Puts a racer's colour over the look, or with null goes back to what the player chose. */
  setTeam(color) {
    this.team = color === null ? null : new THREE.Color(color);
    if (!this.ghost) this.#tint();
  }

  /** Low draws a rougher courier, made to be seen from behind in flight. Up close it wears all its parts. */
  closeUp(on) {
    this.near = on;
    this.#shape();
  }

  // Another outfit may have wings, or its bones elsewhere.
  #fit() {
    const outfit = outfitOf(this.look.skin);
    this.model = MODELS[outfit];
    this.bumps = [...BUMPERS, ...(this.model.bumps ?? [])];
    this.bumpers = new Float32Array(this.bumps.length * 4);
    this.stance = STANCES[outfit] ?? POSES.stand;
    this.hovers = HOVERS.has(outfit);
    rigUp(this.bones, this.skeleton, this.model.rig);
    this.moves.wear(this.model.moves);
    this.#hang();
  }

  // Low spares the springs of a coat, but not those of tails, which are all there is to see of some outfits.
  #hang() {
    this.sways = !this.light || Boolean(this.model.moves?.tails);
    for (const { bone } of this.tails ?? []) {
      bone.matrixAutoUpdate = this.sways;
      if (!this.sways) { bone.rotation.set(0, 0, 0); bone.updateMatrix(); }
    }
  }

  #shape() {
    if (!this.dressed) return;
    const shape = bodyOf(this.look, this.near ? 0 : this.cell);
    this.bodyMaterial.userData.suit?.(shape.userData.kinds);
    this.tall = shape.userData.top ?? this.tall;
    for (const part of this.object3D.children) part.geometry = shape;
  }

  #tint() {
    const color = this.team ?? this.own, body = this.bodyMaterial.userData.uniforms, hex = color?.getHex();
    this.trail?.dress(this.look, hex ?? ACCENT.L, hex ?? ACCENT.R);
    for (const { uTeam } of [body, this.clothMaterial.userData.uniforms]) color ? uTeam.value.set(color.r, color.g, color.b, 1) : uTeam.value.set(0, 0, 0, 0);
    const { dye, finish, fx, wash, magic } = this.team ? inRace(this.look.skin, this.team) : LIVERIES[this.look.skin];
    body.uDye.value = dye;
    body.uFinish.value = finish;
    body.uFx.value = fx;
    body.uMagic.value = magic;
    body.uWash.value = this.team ? wash : 0;
  }

  setVisible(on, vapour = on) {
    this.object3D.visible = on;
    this.scarf.mesh.visible = on;
    if (!this.vapour) return;
    this.vapour.shown = vapour;
    this.vapour.mesh.visible = vapour && this.vapour.strength > 0.01;
  }

  // `over` rolls the body onto its head, 0 to 1, where the world is turned over. `wind` blows on the scarf and the trails of
  // somebody who stands still.
  update(dt, { position, velocity, yaw, hooks = NO_HOOKS, grounded = false, flow = 0, burst = 0, cheer = 0, over = 0, wind = null }) {
    this.cheer = cheer;
    this.over = over;
    dt = dt > 0 ? Math.min(dt, 0.1) : 0;
    this.time += dt;
    this.object3D.position.copy(position);
    this.elbowEase = 1 - Math.exp(-20 * dt);
    if (dt > 0) this.simulate(dt, velocity, yaw, hooks, grounded, burst);
    this.applyPose(hooks);
    this.locate();

    this.scarf.mesh.position.copy(position);
    this.right.set(Math.cos(this.heading.x), 0, -Math.sin(this.heading.x));
    this.scarf.update(dt, wind ? _v.copy(velocity).sub(wind) : velocity, this.anchors, this.right, this.ghost ? null : this.bumpers, grounded ? -FOOT_DROP + 0.03 : -Infinity);
    if (this.ghost) return;
    this.vapour?.update(dt, this.m.speed, this.wrists[0], this.wrists[1], wind);
    const body = this.bodyMaterial.userData.uniforms, cloth = this.clothMaterial.userData.uniforms;
    body.uGlow.value = 0.58 + 0.58 * flow + 0.08 * Math.sin(this.time * 3.1);
    cloth.uGlow.value = flow * flow;
    body.uTick.value = cloth.uTime.value = this.time;
  }

  /** Carries the last pose along to `position`, for frames that do not need a new one. */
  slide(position) {
    _v.subVectors(position, this.object3D.position);
    for (const { matrixWorld: { elements: e } } of this.bone) { e[12] += _v.x; e[13] += _v.y; e[14] += _v.z; }
    this.object3D.position.copy(position);
    this.rig.position.copy(position);
    this.scarf.mesh.position.copy(position);
    if (!this.vapour?.mesh.visible) return;
    for (const wrist of this.wrists) wrist.add(_v);
    this.vapour.write(this.wrists[0], this.wrists[1]);
  }

  getMuzzle(side, out) {
    const right = side === 'right' || side === 'R';
    out.copy(MUZZLE);
    if (!right) out.x = -out.x;
    return out.applyMatrix4(this.bones[right ? 'foreR' : 'foreL'].matrixWorld);
  }

  /** Where the boots are in the world, between the two, and which way is right for the body. A roll turns it round and round. */
  tread(at, side) {
    const l = this.limbs[0].foot.matrixWorld.elements, r = this.limbs[1].foot.matrixWorld.elements;
    side.copy(AXIS_X).applyQuaternion(this.object3D.quaternion);
    return at.set((l[12] + r[12]) / 2, (l[13] + r[13]) / 2, (l[14] + r[14]) / 2);
  }

  simulate(dt, velocity, yaw, hooks, grounded, burst) {
    if (!this.primed) {
      this.lastVelocity.copy(velocity);
      this.primed = true;
    }
    _v.subVectors(velocity, this.lastVelocity).multiplyScalar(1 / dt);
    const jolt = _v.length();
    if (jolt > 220) _v.multiplyScalar(220 / jolt);
    this.accel.lerp(_v, 1 - Math.exp(-14 * dt));
    this.lastVelocity.copy(velocity);
    this.ground += ((grounded ? 1 : 0) - this.ground) * (1 - Math.exp(-13 * dt));

    const m = this.m;
    const flat = (m.flat = Math.hypot(velocity.x, velocity.z)), climb = velocity.y * Math.cos((this.over ?? 0) * PI);
    const speed = (m.speed = Math.hypot(flat, velocity.y));
    const ground = this.ground;
    const air = 1 - ground;

    // Facing follows travel, and the camera when slow.
    let face = yaw;
    if (flat > 1e-3) {
      face += wrap(Math.atan2(-velocity.x, -velocity.z) - yaw) * smoothstep(flat, lerp(5, 1, ground), lerp(15, 4, ground));
    }
    const sin = Math.sin(this.heading.x);
    const cos = Math.cos(this.heading.x);
    m.forwardAccel = -this.accel.x * sin - this.accel.z * cos;
    m.rightAccel = this.accel.x * cos - this.accel.z * sin;

    const left = hooks.left?.active ? 1 : 0;
    const right = hooks.right?.active ? 1 : 0;
    const hooked = (m.hooked += (Math.max(left, right) - m.hooked) * (1 - Math.exp(-12 * dt)));
    m.drop = air * (1 - hooked) * smoothstep(-climb, 4, 16) * (1 - smoothstep(flat, 24, 52));
    m.rise = air * (1 - hooked) * smoothstep(climb, 2, 12) * (1 - smoothstep(speed, 38, 60));
    m.fast = air * smoothstep(speed, 20, 52);
    m.crouch = ground * smoothstep(flat, 10, 15);

    // Body axis: zero is upright, PI / 2 is prone along the direction of travel.
    const travel = speed > 1e-3 ? clamp(PI / 2 - Math.atan2(climb, flat), 0.15, 2.2) : 0.3;
    let lean = lerp(travel * (0.2 + 0.56 * smoothstep(speed, 6, 58)), 1.0, m.drop);
    let bank = -Math.tanh(m.rightAccel / 75) * 0.75;

    this.target.set(POSES.float);
    this.choosePose(dt);
    _v.set(0, 0, 0);
    if (left) _v.add(_w.subVectors(hooks.left.anchor, this.object3D.position).normalize());
    if (right) _v.add(_w.subVectors(hooks.right.anchor, this.object3D.position).normalize());
    let across = 0;
    if (_v.lengthSq() > 1e-3) {
      const ahead = -_v.x * sin - _v.z * cos;
      across = _v.x * cos - _v.z * sin;
      lean = lerp(lean, clamp(Math.atan2(ahead, _v.y + 1e-4), -0.4, 1.7) * 0.85, 0.35 * hooked);
      across = Math.atan2(across, Math.hypot(ahead, _v.y) + 0.3);
      bank -= across * 0.4;
    }
    if (left || right) this.brace(left, right, across);

    lean = lerp(lean, 0.02 + 0.12 * smoothstep(flat, 1, 8) - 0.3 * m.crouch, ground);
    bank = clamp(bank, -1.05, 1.05) * lerp(1, 0.35, ground);
    // Keep the eyes on the route while the body lies along it.
    const t = this.target;
    t[CH.head] -= clamp(lean * 0.72, -0.4, 1.05);
    t[CH.head + 1] += clamp(wrap(yaw - this.heading.x), -0.9, 0.9) * 0.55 - clamp(across, -0.8, 0.8) * 0.3;
    t[CH.head + 2] -= bank * 0.3;

    if (burst > this.prevBurst + 0.25) {
      this.spinGoal += this.bank.x > 0.02 || (left && !right) ? TAU : -TAU;
      this.moves.stroke(1);
    }
    this.prevBurst = burst;

    for (let i = 0; i < 2; i++) {
      const on = i ? right : left;
      if (on && !this.wasActive[i]) {
        this.kick[i].v += 7.5;
        this.poseVel[CH.chest] -= 2.6;
        this.poseVel[CH.chest + 1] += i ? -2 : 2;
      } else if (!on && this.wasActive[i]) {
        // Follow through: the arm is flung out and up before it sweeps back.
        this.poseVel[CH.arm[i]] += 3.2;
        this.poseVel[CH.arm[i] + 1] += 2.4;
        this.poseVel[CH.chest + 1] += i ? 1.6 : -1.6;
        this.moves.stroke(0.45);
      }
      this.wasActive[i] = !!on;
      this.aim[i] += (on - this.aim[i]) * (1 - Math.exp(-(on ? 17 : 10) * dt));
    }

    const steps = Math.ceil(dt / (this.light ? 1 / 45 : SUBSTEP) - 1e-6);
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.heading.step(this.heading.x + wrap(face - this.heading.x), h);
      this.lean.step(lean, h);
      this.bank.step(bank, h);
      this.spin.step(this.spinGoal, h);
      this.kick[0].step(0, h);
      this.kick[1].step(0, h);
      springPose(this.pose, this.poseVel, this.target, h);
    }
    if (this.spinGoal && Math.abs(this.spinGoal - this.spin.x) < 2e-3) {
      this.spin.x -= this.spinGoal;
      this.spinGoal = 0;
    }
    if (this.sways) this.swayCoat(steps, h, velocity);
    m.bank = this.bank.x;
    this.moves.step(dt, m, ground, this.time);
  }

  /** Writes the target pose for the current motion. */
  choosePose(dt) {
    const { target: t, m, time, ground } = this;
    const air = 1 - ground;
    mixPose(t, POSES.rise, m.rise);
    mixPose(t, POSES.fall, m.drop);
    mixPose(t, POSES.swing, m.hooked * air);
    mixPose(t, POSES.dive, m.fast * (1 - 0.45 * m.hooked) * (1 - m.drop));
    const move = smoothstep(m.flat, 0.6, 4);
    mixPose(t, this.stance, ground * (1 - move));
    mixPose(t, POSES.run, ground * move);
    mixPose(t, POSES.slide, m.crouch);
    const spinning = clamp(Math.abs(this.spinGoal - this.spin.x) / 1.4, 0, 1);
    mixPose(t, POSES.burst, spinning);
    if (this.cheer) {
      mixPose(t, POSES.cheer, this.cheer);
      for (const arm of CH.arm) t[arm + 1] += Math.sin(time * 7 + arm) * 0.05 * this.cheer;
    }

    const calm = ground * (1 - move);
    const breath = Math.sin(time * 1.75);
    t[CH.chest] -= breath * 0.022 * calm;
    t[CH.clav[0]] += (0.02 + breath * 0.025) * calm;
    t[CH.clav[1]] += (0.02 + breath * 0.025) * calm;
    t[CH.hipsPos] += Math.sin(time * 0.6) * 0.014 * calm;
    t[CH.hipsPos + 1] += (breath * 0.003 + (this.hovers ? 0.028 * Math.sin(time * 1.3) : 0)) * calm;
    t[CH.spine + 2] -= Math.sin(time * 0.6) * 0.02 * calm;
    t[CH.head + 1] += (Math.sin(time * 0.37) + Math.sin(time * 0.83 + 1)) * 0.12 * calm;
    t[CH.head] += Math.sin(time * 0.51 + 2) * 0.04 * calm;

    const run = ground * move * (1 - m.crouch);
    this.stride = (this.stride + dt * (4 + m.flat * 0.9)) % TAU;
    // Limbs trail the push of the hooks, and buffet a little in fast air.
    const swing = air * (1 - spinning);
    const trailZ = -Math.tanh(m.forwardAccel / 90) * 0.2 * swing;
    const trailX = -Math.tanh(m.rightAccel / 90) * 0.17 * swing;
    const buffet = m.fast * 0.014;
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const step = this.stride + i * PI;
      const leg = CH.leg[i];
      const arm = CH.arm[i];
      t[leg] += side * trailX + buffet * Math.sin(time * 17 + i * 2);
      t[leg + 1] += run * Math.max(0, Math.sin(step)) * 0.2;
      t[leg + 2] += trailZ * (i ? 0.8 : 1) + run * Math.cos(step) * 0.34 + buffet * Math.sin(time * 21 + i * 3);
      t[arm] += buffet * 0.7 * Math.sin(time * 23 + i);
      t[arm + 1] += buffet * Math.sin(time * 19 + i * 2) + m.drop * 0.035 * Math.sin(time * 7 + i * 2.4);
      t[arm + 2] -= run * Math.cos(step) * 0.26;
      t[CH.hand[i] + 1] += calm * 0.05 * Math.sin(time * 0.9 + i);
    }
    t[CH.hipsPos + 1] += run * Math.abs(Math.sin(this.stride)) * 0.035;
    t[CH.chest + 1] += run * Math.cos(this.stride) * 0.14;
  }

  /** Turns the torso into the pull of the active hooks. across is the angle to the right. */
  brace(left, right, across) {
    const t = this.target;
    const toward = -clamp(across, -0.9, 0.9);
    if (left && right) {
      t[CH.chest] -= 0.16;
      t[CH.spine] -= 0.08;
    } else {
      const reach = left ? -1 : 1;
      t[CH.chest + 1] += reach * 0.34 + toward * 0.3;
      t[CH.spine + 1] += reach * 0.16 + toward * 0.2;
      t[CH.chest + 2] += reach * 0.14;
      t[CH.spine + 2] += reach * 0.08;
    }
    for (let i = 0; i < 2; i++) {
      if (!(i ? right : left)) continue;
      t[CH.clav[i]] = 0.3;
      t[CH.clav[i] + 1] = left && right ? 0.1 : 0.25;
      t[CH.hand[i]] = -0.18;
      t[CH.hand[i] + 1] = 0.1;
    }
  }

  /** Coat tails hang between gravity and the relative wind, with a chain of soft springs. */
  swayCoat(steps, h, velocity) {
    this.bones.hips.getWorldQuaternion(_q).invert();
    const { time, m } = this;
    const pull = Math.min(6, (m.speed / 11) ** 1.4);
    const calm = 1 - smoothstep(m.speed, 1, 8);
    _w.set(0, -1, 0).addScaledVector(velocity, m.speed > 1e-3 ? -pull / m.speed : 0);
    _w.applyQuaternion(_q);
    // In level flight the tails hug the legs. They fly fully up only in a fall.
    const lift = (Math.min(1.85, Math.atan2(Math.max(_w.z, 0.1), -_w.y)) - 0.1) * lerp(0.34, 0.95, m.drop);
    const side = clamp(_w.x / (1 + pull), -0.6, 0.6);
    const flutter = 0.03 * calm + 0.16 * smoothstep(m.speed, 4, 40);
    const pace = 3 + 13 * smoothstep(m.speed, 4, 40);
    // Tails of fur stand off the body by themselves, spread like a fan, and wag.
    const { lift: stiff = 0, gain = 1, fan = 0, wag = 0 } = this.model.moves?.tails ?? {};
    for (let k = 0; k < this.tails.length; k++) {
      const tail = this.tails[k];
      const out = k < 6 ? -1 : 1;
      // The thigh pushes its own tail back and out of the way.
      _v.set(0, -1, 0).applyQuaternion(this.limbs[k < 6 ? 0 : 1].thigh.quaternion);
      const back = Math.max(lift * gain + stiff, Math.atan2(_v.z, Math.max(0.2, -_v.y)) + 0.1);
      const away = out * (Math.max(0, out * _v.x) * 0.8 + (Math.floor(k / 3) % 2 ? fan : fan * 0.3));
      const wave = flutter * Math.sin(time * pace - tail.lag) + wag * Math.sin(time * 1.9 - tail.lag);
      for (let i = 0; i < steps; i++) {
        tail.lift.step(back * tail.share + wave, h);
        tail.side.step((side + away) * tail.share + wave * 0.4, h);
      }
    }
  }

  applyPose(hooks) {
    const { bones, pose: p } = this;
    this.object3D.quaternion.setFromAxisAngle(AXIS_Y, this.heading.x)
      .multiply(_q.setFromAxisAngle(AXIS_Z, this.bank.x + (this.over ?? 0) * PI))
      .multiply(_q.setFromAxisAngle(AXIS_X, -this.lean.x))
      .multiply(_q.setFromAxisAngle(AXIS_Y, this.spin.x));
    this.rig.position.copy(this.object3D.position);
    this.rig.quaternion.copy(this.object3D.quaternion);

    bones.hips.position.set(p[CH.hipsPos], PELVIS_Y + p[CH.hipsPos + 1], -p[CH.hipsPos + 2]);
    turn(bones.hips, p, CH.hips, 1);
    turn(bones.spine, p, CH.spine, 1);
    turn(bones.chest, p, CH.chest, 1);
    turn(bones.neck, p, CH.head, 0.45);
    turn(bones.head, p, CH.head, 0.55);
    if (this.sways) for (const tail of this.tails) tail.bone.rotation.set(-tail.lift.x, 0, tail.side.x);
    for (let i = 0; i < 2; i++) this.applyLeg(i);
    bones.chest.updateWorldMatrix(true, false);
    for (let i = 0; i < 2; i++) this.applyArm(i, hooks);
    this.rig.updateMatrixWorld(true);
  }

  applyLeg(i) {
    const { pose: p } = this;
    const { thigh, shin, foot } = this.limbs[i];
    const { hips } = this.bones;
    const side = i ? 1 : -1;
    const c = CH.leg[i];
    // Targets are fixed to the body, so the feet stay planted while the hips shift.
    _s.copy(thigh.position).applyQuaternion(hips.quaternion).add(hips.position);
    _t.set(side * (p[c] - HIP[0]), HIP[1] + p[c + 1], HIP[2] - p[c + 2]);
    _pole.set(side * p[c + 3], p[c + 4], -p[c + 5]);
    const shinQ = solveLimb(thigh, shin, _s, _t, _pole, THIGH, SHIN, -1, hips.quaternion);
    foot.quaternion.setFromAxisAngle(AXIS_X, -p[CH.foot[i]]);
    _q.setFromAxisAngle(AXIS_Y, -side * (i ? 0.12 : 0.3));
    _q.premultiply(shinQ.invert());
    foot.quaternion.slerp(_q, this.hovers ? this.ground * clamp(this.m.flat, 0, 1) : this.ground);
  }

  applyArm(i, hooks) {
    const { pose: p, poseVel } = this;
    const { chest } = this.bones;
    const { clav, pad, upper, fore, hand, grip } = this.limbs[i];
    const side = i ? 1 : -1;
    const c = CH.arm[i];
    clav.rotation.set(0, side * p[CH.clav[i] + 1], side * p[CH.clav[i]]);
    _s.copy(upper.position).applyQuaternion(clav.quaternion).add(clav.position);
    _t.set(side * p[c], p[c + 1], -p[c + 2]);
    _pole.set(side * p[c + 3], p[c + 4], -p[c + 5]);

    const aim = this.aim[i];
    if (aim > 1e-3) {
      const hook = i ? hooks.right : hooks.left;
      if (hook?.active) {
        _w.copy(hook.anchor).applyMatrix4(_m.copy(chest.matrixWorld).invert()).sub(_s);
        if (_w.lengthSq() < 0.01) _w.set(side * 0.2, 0.5, -1);
        _w.normalize();
        // Shoulder limits: not behind the back, not far across the chest.
        _w.z = Math.min(_w.z, 0.3);
        _w.x = side * Math.max(side * _w.x, -0.4);
        this.reach[i].copy(_w).normalize();
      }
      const ease = aim * aim * (3 - 2 * aim);
      // Swing along an arc that bows outward, so the hand never cuts through the shoulder.
      const length = lerp(Math.max(0.1, _t.length()), ARM * (0.975 - Math.max(-0.02, this.kick[i].x)), ease);
      const bow = Math.max(0, 0.6 - _t.normalize().dot(this.reach[i])) * ease * (1 - ease) * 2.4;
      _t.lerp(this.reach[i], ease);
      _t.x += side * bow;
      _t.normalize().multiplyScalar(length);
      _w.set(side * HOOK_POLE.x, HOOK_POLE.y, HOOK_POLE.z);
      _pole.lerp(_w, ease);
      if (hook?.active) {
        // The spring rides along, so release starts from where the arm really is.
        p[c] += (side * _t.x - p[c]) * ease;
        p[c + 1] += (_t.y - p[c + 1]) * ease;
        p[c + 2] += (-_t.z - p[c + 2]) * ease;
        for (let k = 0; k < 3; k++) poseVel[c + k] *= 1 - ease;
      }
    }
    // Swinging from front to back must pass outside the ribs, not through the shoulder.
    const tuck = 1 - smoothstep(_t.length(), 0.12, 0.3);
    _t.x += side * 0.25 * tuck;
    // Ease the elbow around the arm. Without this it snaps over when the arm sweeps past its pole.
    const elbow = this.elbows[i];
    _w.copy(_t).normalize();
    _pole.addScaledVector(_w, -_pole.dot(_w)).normalize();
    elbow.lerp(_pole, this.elbowEase);
    _t.add(_s);
    solveLimb(upper, fore, _s, _t, elbow, UPPER, FORE, 1, clav.quaternion);
    // The shoulder guard follows part of the arm's swing. A plain slerp would flip with the arm overhead.
    _t.sub(_s).normalize().applyQuaternion(_q.copy(clav.quaternion).invert());
    _t.multiplyScalar(0.42).add(_w.set(side * 0.12, -0.58, 0)).normalize();
    pad.quaternion.setFromUnitVectors(DOWN, _t);
    hand.rotation.set(0, 0, -side * p[CH.hand[i]]);
    grip.rotation.set(0, 0, -side * Math.max(0, p[CH.hand[i] + 1]) * 1.5);
  }

  /** Refreshes the points other systems hang from the body. */
  locate() {
    const { position } = this.object3D;
    this.getMuzzle('left', this.wrists[0]);
    this.getMuzzle('right', this.wrists[1]);
    for (let i = 0; i < 2; i++) {
      this.anchors[i].copy(SCARF_ROOT);
      if (!i) this.anchors[i].x = -SCARF_ROOT.x;
      this.anchors[i].applyMatrix4(this.bones.chest.matrixWorld).sub(position);
    }
    for (let i = 0; i < this.bumps.length; i++) {
      const b = this.bumps[i];
      _v.set(b[1], b[2], b[3]).applyMatrix4(this.bones[b[0]].matrixWorld).sub(position);
      _v.toArray(this.bumpers, i * 4);
      this.bumpers[i * 4 + 3] = b[4];
    }
  }
}

const DOWN = new THREE.Vector3(0, -1, 0);
const AXIS_X = new THREE.Vector3(1, 0, 0);
const AXIS_Y = new THREE.Vector3(0, 1, 0);
const AXIS_Z = new THREE.Vector3(0, 0, 1);
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _s = new THREE.Vector3();
const _t = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

function turn(bone, p, c, share) {
  bone.rotation.set(-p[c] * share, p[c + 1] * share, p[c + 2] * share);
}
