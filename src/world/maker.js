import baked from './bakes.js';
import { COURSES } from './courses.js';
import { packed, receive } from '../core/made.js';
import { Level } from './level.js';
import { LevelView } from './view.js';

// A worker that builds a map with the game's own code and sends home what that made. `have` are the names the page has.
onmessage = ({ data: { id, quality, have, start } }) => {
  if (start) receive(start);
  new LevelView(new Level(COURSES[id], baked[id])).setQuality(quality);
  const { things, buffers } = packed({ skip: have });
  postMessage(things, buffers);
};
