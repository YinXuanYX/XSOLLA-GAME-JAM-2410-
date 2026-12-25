import { MathUtils, Vector3 } from 'three';
import { clamp } from '../core/noise.js';
import { FLIGHT } from '../core/constants.js';
import { TRAILS, trailOf } from '../net/looks.js';
import { Run } from './run.js';

const LANDING = 2;                    // seconds a run without input gets to come to rest
export const BESIDE = 0.45;           // the camera stands this far to the side of what it looks at
export const NEAR = 4.6, FAR = 6.2;   // metres to the courier, and to one who gets little of the picture
export const EYE = 0.55;
const TALL = 1.9;                     // metres of courier, from the soles to the tip of a crest
const LENS = Math.tan(MathUtils.degToRad(19));
const JOY = 1.7;                      // seconds with the arms up
const TURN = 0.011;                   // radians for each pixel dragged
const BREEZE = 7;                     // metres a second that carry a trail off, so that it can be seen without flying
const CALM = new Vector3(), UP = new Vector3(0, 1, 0), _right = new Vector3(), _aim = new Vector3(), _wind = new Vector3();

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

  // room: the box of the free part of the screen, where the courier stands. calm: a media query for people who want no motion.
  // suit: puts on what they try, or what they wear.
  constructor({ state, avatar, effects, camera, drawn, room, calm, suit = () => {} }) {
    Object.assign(this, { state, avatar, effects, camera, drawn, room, calm, suit });
  }

  enter() {
    this.open = true;
    this.#level = null;
    this.#turned = this.#burst = this.#joy = this.#swing.at = this.#swing.speed = 0;
    this.#part = null;
    this.avatar.closeUp(true);
    this.#hide(true);
  }

  leave() {
    if (!this.open) return;
    this.open = false;
    this.run = null;
    this.try(null);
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

  // Turns to where a part of the look can be seen, and stays there until it is another. A scarf hangs down the back, and a
  // trail needs some wind.
  face(part) {
    this.#turned = 0;
    this.#part = part;
  }

  // The same for one that has just been put on. A skin or a crest comes with a quick spin.
  show(part) {
    this.face(part);
    if ((part === 'skin' || part === 'crest') && this.#burst < 0.3 && !this.calm.matches) this.#burst = 1;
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
    const goal = this.#part === 'scarf' ? Math.PI : 0, swing = this.#swing;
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
    const { avatar, camera } = this, still = this.#part !== 'trail' && trailOf(avatar.look) === TRAILS[0].id, wind = still ? null : _wind.setFromMatrixColumn(camera.matrixWorld, 0).setY(0.12).setLength(BREEZE);
    avatar.update(dt, { position: this.drawn, velocity: CALM, yaw: this.#level.spawnYaw + this.#turned, grounded: true, burst: this.#burst, cheer: Math.min(1, this.#joy * 2.5), wind });
  }

  // Puts the courier in the middle of the room, as big as it allows, by looking past them.
  #frame() {
    const { camera, drawn } = this, box = this.room(), wide = innerWidth, high = innerHeight;
    const share = clamp(Math.min(box.height * 0.9, box.width * 2.1) / high, 0.12, 0.6), half = TALL / share / 2;
    const far = clamp(half / LENS, NEAR, FAR), at = this.#level.spawnYaw + BESIDE + this.#swing.at;
    camera.position.set(drawn.x - Math.sin(at) * far, drawn.y + EYE, drawn.z - Math.cos(at) * far);
    _right.set(-Math.cos(at), 0, Math.sin(at));
    _aim.copy(drawn)
      .addScaledVector(_right, -((box.left + box.width / 2) / wide * 2 - 1) * half * (wide / high))
      .addScaledVector(UP, -(1 - (box.top + box.height / 2) / high * 2) * half);
    camera.up.copy(UP);
    camera.lookAt(_aim);
    camera.fov = MathUtils.radToDeg(2 * Math.atan(half / far));
    camera.updateProjectionMatrix();
  }

  // Ropes and sparks of the flight that waits.
  #hide(on) { this.effects.root.visible = this.effects.fx.visible = !on; }
}
