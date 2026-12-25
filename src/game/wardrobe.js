import { MathUtils, Vector3 } from 'three';
import { clamp, damp } from '../core/noise.js';
import { FLIGHT } from '../core/constants.js';
import { VAPOURS, vapourOf } from '../net/looks.js';
import { Run } from './run.js';

const LANDING = 2;                    // seconds a run without input gets to come to rest
export const BESIDE = 0.45;           // the camera stands this far to the side of what it looks at
export const NEAR = 4.6, FAR = 6.2;   // metres to the courier, and to one who gets little of the picture
export const EYE = 0.55;
const TALL = 1.9;                     // metres of courier, from the soles to the tip of a crest
const LENS = Math.tan(MathUtils.degToRad(19));
const JOY = 1.7;                      // seconds with the arms up
const TURN = 0.011;                   // radians for each pixel dragged
const BREEZE = 7;                     // metres a second that carry a wrist vapour off, so that it can be seen without flying
// Flying on the spot: metres above the platform, the speed that the pose is of, and the one of the air, slow enough to see a trail in it.
const HOVER = 0.9, POSE = 56, WIND = 13;
const CALM = new Vector3(), UP = new Vector3(0, 1, 0), _right = new Vector3(), _aim = new Vector3(), _wind = new Vector3(), _at = new Vector3(), _go = new Vector3(), _boots = new Vector3(), _side = new Vector3();

// Where the courier comes to rest on the start platform of a level.
export function landing(level) {
  const run = new Run(level), still = { yaw: level.spawnYaw, moveX: 0, moveZ: 0, left: false, right: false, eye: new Vector3(), aim: new Vector3(0, 0, -1) };
  for (let t = 0; t < LANDING; t += FLIGHT.STEP) run.step(FLIGHT.STEP, still);
  return run;
}

// The dressing room of the Profile screen and of the shop: the start platform of the map behind the menu, with the courier
// facing the camera. While it is open the flight waits where it was, so leaving goes on with it.
export class Wardrobe {
  open = false;
  run = null;      // what the scenery follows meanwhile
  trying = null;   // a look that they only try on
  #level = null;
  #turned = 0;
  #burst = 0;
  #part = null;    // what they look at
  #joy = 0;
  #swing = { at: 0, speed: 0 };
  #flying = false;
  #lift = 0;                // 0 on the platform, 1 in the air
  #weave = 0;
  #travel = new Vector3();  // how far the courier would have come

  // trail: what this courier leaves behind. room: the box of the free part of the screen, where the courier stands.
  // calm: a media query for people who want no motion. suit: puts on what they try, or what they wear.
  constructor({ state, avatar, trail = null, effects, camera, drawn, room, calm, suit = () => {} }) {
    Object.assign(this, { state, avatar, trail, effects, camera, drawn, room, calm, suit });
  }

  enter() {
    this.open = true;
    this.#level = null;
    this.#turned = this.#burst = this.#joy = this.#swing.at = this.#swing.speed = this.#lift = this.#weave = 0;
    this.#part = null;
    this.#flying = false;
    this.#travel.set(0, 0, 0);
    this.trail?.cut();
    this.avatar.closeUp(true);
    this.#hide(true);
  }

  leave() {
    if (!this.open) return;
    this.open = false;
    this.run = null;
    this.#flying = false;
    this.try(null);
    this.trail?.cut();
    this.trail?.origin.set(0, 0, 0);
    this.avatar.closeUp(false);
    this.#hide(false);
    const { avatar, state: { run, pilot } } = this, { flight } = run, { velocity } = flight;
    const now = { position: flight.position, velocity, yaw: pilot?.yaw ?? 0, hooks: flight.hooks, grounded: flight.grounded, flow: run.flow };
    avatar.reset(flight.position, Math.atan2(-velocity.x, -velocity.z));
    avatar.setVisible(run.state !== 'dead');
    // Back in the pose of a flight, with the scarf in the wind.
    for (let i = 0; i < 20; i++) avatar.update(1 / 30, now);
  }

  turn(pixels) { this.#turned += pixels * TURN; }

  // A look to see on the courier without wearing it, or null to go back to their own.
  try(look) {
    if (look === null && this.trying === null) return;
    this.trying = look;
    this.suit();
  }

  // Takes off, because only somebody who flies has a trail, or lands again.
  fly(on) {
    this.#flying = on;
    if (on) this.#part = null;
  }

  // Turns to where a part of the look can be seen, and stays there until it is another. A scarf hangs down the back, and a
  // wrist vapour needs some wind.
  face(part) {
    this.#turned = 0;
    this.#part = part;
  }

  // The same for one that has just been put on. A skin, crest or trail comes with a quick spin.
  show(part) {
    if (!this.#flying) this.face(part);
    if (['skin', 'crest', 'trail', 'tint'].includes(part) && this.#burst < 0.3 && !this.calm.matches) this.#burst = 1;
  }

  // Something is theirs now, and they are happy about it.
  cheer() {
    if (this.calm.matches) return;
    this.#joy = JOY;
    this.#burst = 1;
  }

  update(dt) {
    // A map picked just before may have come up behind the menu since.
    if (this.#level !== this.state.level) this.#arrive();
    this.run.clock += dt;
    this.#burst = Math.max(0, this.#burst - dt * 1.8);
    this.#joy = Math.max(0, this.#joy - dt);
    const goal = this.#part === 'scarf' && !this.#flying ? Math.PI : 0, swing = this.#swing, up = Number(this.#flying);
    this.#lift = this.calm.matches || Math.abs(up - this.#lift) < 0.002 ? up : this.#lift + (up - this.#lift) * damp(3, dt);
    if (this.calm.matches) swing.at = goal;
    else {
      swing.speed += (20 * (goal - swing.at) - 9 * swing.speed) * dt;
      swing.at += swing.speed * dt;
    }
    this.#dress(dt);
    this.#frame();
  }

  #arrive() {
    const { avatar, state: { level } } = this;
    this.#level = level;
    this.run = landing(level);
    this.drawn.copy(this.run.flight.position);
    avatar.reset(this.drawn, level.spawnYaw);
    avatar.setVisible(true);
    for (let i = 0; i < 20; i++) this.#dress(1 / 30);
  }

  #dress(dt) {
    const { avatar, trail, camera, drawn } = this, yaw = this.#level.spawnYaw + this.#turned, lift = this.#lift, burst = this.#burst;
    if (!lift) {
      const still = this.#part !== 'vapour' && vapourOf(avatar.look) === VAPOURS[0].id;
      const wind = still ? null : _wind.setFromMatrixColumn(camera.matrixWorld, 0).setY(0.12).setLength(BREEZE);
      avatar.update(dt, { position: drawn, velocity: CALM, yaw, grounded: true, burst, cheer: Math.min(1, this.#joy * 2.5), wind });
      return trail?.feed(dt, null);
    }
    // They weave a little, so that the trail behind them has a bend to show.
    const t = this.#weave += this.calm.matches ? 0 : dt;
    _go.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    _side.set(Math.cos(yaw), 0, -Math.sin(yaw));
    _at.copy(drawn).addScaledVector(UP, lift * (HOVER + 0.14 * Math.sin(t * 2.9))).addScaledVector(_side, lift * 0.42 * Math.sin(t * 2.1));
    this.#travel.addScaledVector(_go, WIND * lift * dt);
    _aim.copy(_go).multiplyScalar(WIND * lift);
    avatar.update(dt, { position: _at, velocity: _go.multiplyScalar(POSE * lift).addScaledVector(_side, 8 * lift * Math.cos(t * 2.1)), yaw, grounded: lift < 0.2, flow: lift, burst });
    if (!trail) return;
    trail.origin.copy(this.#travel);
    trail.feed(dt, avatar.tread(_boots, _side).add(this.#travel), _side, _aim, lift * (1 + 0.8 * burst));
  }

  // Puts the courier in the middle of the room, as big as it allows, by looking past them. In the air they give way to their trail.
  #frame() {
    const { camera, drawn } = this, box = this.room(), wide = innerWidth, high = innerHeight, lift = this.#lift;
    const share = clamp(Math.min(box.height * 0.9, box.width * 2.1) / high, 0.12, 0.6) * (1 - 0.3 * lift), half = TALL / share / 2;
    const far = clamp(half / LENS, NEAR, FAR), at = this.#level.spawnYaw + BESIDE + 0.2 * lift + this.#swing.at;
    camera.position.set(drawn.x - Math.sin(at) * far, drawn.y + EYE, drawn.z - Math.cos(at) * far);
    _right.set(-Math.cos(at), 0, Math.sin(at));
    _aim.copy(drawn).addScaledVector(UP, HOVER * lift)
      .addScaledVector(_right, -((box.left + box.width * (0.5 - 0.2 * lift)) / wide * 2 - 1) * half * (wide / high))
      .addScaledVector(UP, -(1 - (box.top + box.height / 2) / high * 2) * half);
    camera.up.copy(UP);
    camera.lookAt(_aim);
    camera.fov = MathUtils.radToDeg(2 * Math.atan(half / far));
    camera.updateProjectionMatrix();
  }

  // Ropes and sparks of the flight that waits.
  #hide(on) { this.effects.root.visible = this.effects.fx.visible = !on; }
}
