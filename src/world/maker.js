import { COURSES } from './courses.js';
import { packed, receive } from '../core/made.js';
import { cloudVolume } from '../render/textures.js';
import { Level } from './level.js';
import { LevelView } from './view.js';
import baked from './bakes.js';
import book from './chase/legs.js';
import { rehearse } from './chase/Place.js';

// A worker that builds a map with the game's own code and sends home what that made. `have` are the names the page has.
// For a chase it only makes what that shows of the map.
self.onmessage = ({ data: { start, clouds, id, quality, line, have, chase } }) => {
  if (start) {
    receive(start);
    // Several maps paint their sky with it, and there is time for it now.
    if (clouds) cloudVolume();
    return;
  }
  if (chase) rehearse(id, book, baked, quality);
  else new LevelView(new Level(COURSES[id], line)).setQuality(quality);
  const { things, buffers } = packed({ skip: have });
  postMessage(things, buffers);
};
