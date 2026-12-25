import { packed } from '../core/made.js';
import { CELLS, bodyOf } from './bodies.js';

// A worker that makes a body with the game's own code and sends it home with all its rough copies.
self.onmessage = ({ data: look }) => {
  for (const cell of [0, ...CELLS]) bodyOf(look, cell);
  const { things, buffers } = packed();
  postMessage(things, buffers);
};
