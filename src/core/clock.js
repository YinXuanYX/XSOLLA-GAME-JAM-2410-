import { FLIGHT } from './constants.js';

// Turns uneven display frames into even physics steps. `alpha` is how far the picture sits
// between the last two steps, so motion stays smooth on any refresh rate.
export class FixedClock {
  constructor() { this.left = 0; }

  reset() { this.left = 0; }

  advance(dt, step) {
    this.left = Math.min(this.left + dt, FLIGHT.STEP * FLIGHT.MAX_STEPS);
    while (this.left >= FLIGHT.STEP - 1e-9) {
      this.left -= FLIGHT.STEP;
      step(FLIGHT.STEP);
    }
    return Math.max(0, this.left / FLIGHT.STEP);
  }
}
