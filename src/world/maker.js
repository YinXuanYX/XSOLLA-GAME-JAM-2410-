import { COURSES } from './courses.js';
import { packed, receive } from '../core/made.js';
import { cloudVolume, detailTexture, slopeTexture } from '../render/textures.js';
import { plants } from './foliage.js';
import { Level } from './level.js';
import { LevelView } from './view.js';
import baked from './bakes.js';
import book from './chase/legs.js';
import { rehearse } from './chase/Place.js';

const SHARED = { detail: detailTexture, slopes: slopeTexture, clouds: cloudVolume, plants };

// A worker that builds a map with the game's own code and sends home what that made. `have` are the names the page has.
// For a chase it only makes what that shows of the map. First it makes what the page `lacks` of the things all maps share.
self.onmessage = ({ data: { start, lacks, id, quality, line, have, chase } }) => {
  if (start) {
    receive(start);
    for (const name of lacks) {
      SHARED[name]();
      postMessage({ shared: packed({ only: [name] }).things });
    }
    return;
  }
  if (chase) rehearse(id, book, baked, quality);
  else new LevelView(new Level(COURSES[id], line)).setQuality(quality);
  const { things, buffers } = packed({ skip: have });
  postMessage(things, buffers);
};
