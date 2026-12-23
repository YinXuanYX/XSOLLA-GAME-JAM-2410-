import baked from './bakes.js';
import { COURSES } from './courses.js';
import { packed, receive } from '../core/made.js';
import { cloudVolume } from '../render/textures.js';
import { Level } from './level.js';
import { LevelView } from './view.js';

// A worker that builds a map with the game's own code and sends home what that made. `have` are the names the page has.
onmessage = ({ data: { start, clouds, id, quality, have } }) => {
  if (start) {
    receive(start);
    // Several maps paint their sky with it, and there is time for it now.
    if (clouds) cloudVolume();
    return;
  }
  new LevelView(new Level(COURSES[id], baked[id])).setQuality(quality);
  const { things, buffers } = packed({ skip: have });
  postMessage(things, buffers);
};
