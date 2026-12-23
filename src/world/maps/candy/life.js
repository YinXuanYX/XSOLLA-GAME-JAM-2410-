import { Group } from 'three';

// Everybody who lives here, and what floats about.
export class Life {
  constructor() { this.root = new Group(); this.fx = new Group(); }
  setQuality() {}
  update() {}
  dispose() {}
}
