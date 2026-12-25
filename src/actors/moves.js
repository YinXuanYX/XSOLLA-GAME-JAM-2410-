import { MathUtils } from 'three';

const { clamp, lerp, smoothstep } = MathUtils;
const SIDES = ['L', 'R'];
const STILL = 1e-3;   // a jet that is off is this big, because nothing can be turned with a size of nothing

// Moves what only some outfits have. A model says how in `moves`:
//   wings   { fold, sweep, open }: for standing, for speed and for braking, the turn of each of the three joints of the left
//           wing as [pitch, yaw, roll] in radians. `beat` is how far a stroke turns them: [pitch, yaw, roll]
//   rotors  a list for rotor0 on: { axis: 'x', idle, fast }, in radians a second. A burst whirls them round
//   jets    { idle, fast }: how big the flames are when standing and at speed. A burst makes them half as big again
//   tails   { lift, gain, fan, wag }: read by the coat's own springs in Avatar.js
export class Moves {
  #open = 0;
  #sweep = 0;
  #thrust = 0;
  #beat = { at: 0, speed: 0 };
  #whirl = 0;
  #angles = [0, 0, 0];

  constructor(bones) { this.bones = bones; }

  wear(moves = {}) {
    this.moves = moves;
    this.busy = Boolean(moves.wings || moves.rotors || moves.jets);
    this.reset();
  }

  reset() {
    this.#open = this.#sweep = this.#thrust = this.#whirl = this.#beat.at = this.#beat.speed = 0;
    this.pose(0, 0);
  }

  // One stroke of the wings, which also whirls whatever spins.
  stroke(power) { this.#beat.speed += 13 * power; this.#whirl += power; }

  // m: how the courier moves, from Avatar.simulate. ground: 1 while standing.
  step(dt, m, ground, time) {
    if (!this.busy) return;
    const air = 1 - ground, near = (rate) => 1 - Math.exp(-rate * dt), beat = this.#beat;
    const brake = clamp(Math.max(m.drop, m.rise * 0.8, Math.abs(m.rightAccel) / 90, (1 - m.fast) * 0.75), 0, 1);
    this.#open += (air * brake - this.#open) * near(7);
    this.#sweep += (air * (1 - brake) - this.#sweep) * near(5);
    // The spring of a stroke, in small steps so that a slow frame does not throw it.
    for (let left = dt; left > 0; left -= 1 / 120) {
      const h = Math.min(left, 1 / 120);
      beat.speed += (-190 * beat.at - 13 * beat.speed) * h;
      beat.at += beat.speed * h;
    }
    this.#thrust += (lerp(this.moves.jets?.idle ?? 0, this.moves.jets?.fast ?? 1, smoothstep(m.speed, 6, 62)) * (0.25 + 0.75 * air) + this.#whirl * 0.5 - this.#thrust) * near(9);
    this.#whirl *= Math.exp(-2.6 * dt);
    this.moves.rotors?.forEach(({ idle = 0.6, fast = 6 }, i) => { this.#angles[i] = (this.#angles[i] + dt * (lerp(idle, fast, smoothstep(m.speed, 3, 60)) + Math.sign(fast || 1) * this.#whirl * 9)) % (Math.PI * 2); });
    this.pose(time, m.bank ?? 0);
  }

  pose(time, bank) {
    const { bones, moves: { wings, rotors, jets } = {} } = this;
    rotors?.forEach(({ axis = 'z' }, i) => { bones[`rotor${i}`].rotation[axis] = this.#angles[i]; });
    SIDES.forEach((side, right) => {
      if (jets) bones[`jet${side}`].scale.setScalar(Math.max(STILL, this.#thrust * (0.9 + 0.1 * Math.sin(time * 41 + right * 2) + 0.06 * Math.sin(time * 67))));
      if (!wings) return;
      const way = right ? -1 : 1, open = this.#open, sweep = this.#sweep * (1 - open), fold = Math.max(0, 1 - open - sweep), { beat = [0, 0.1, 0.5] } = wings;
      // They shiver in fast air and breathe while hanging in it.
      const live = 0.025 * sweep * Math.sin(time * 23 + right) + 0.10 * open * Math.sin(time * 4.6) + 0.02 * fold * Math.sin(time * 1.7), stroke = this.#beat.at * 1.1 + live;
      for (let j = 0; j < 3; j++) {
        const at = (k) => wings.fold[j][k] * fold + wings.sweep[j][k] * sweep + wings.open[j][k] * open + beat[k] * stroke * (j ? -0.45 * j : 1), { rotation } = bones[`wing${j}${side}`];
        rotation.set(at(0), way * at(1), way * at(2) + (j ? 0 : bank * 0.22));
      }
    });
  }
}
