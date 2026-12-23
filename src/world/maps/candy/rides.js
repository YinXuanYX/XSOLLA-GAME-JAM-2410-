import { Group } from 'three';

// What you can hook on to and be thrown by: the sleigh, the dragon, the express, and the pads.
export class Rides {
  constructor() { this.root = new Group(); this.fx = new Group(); }
  setQuality() {}
  update() {}
  dispose() {}
}
