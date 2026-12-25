import { COURSES } from './courses.js';
import { ask, packed, receive } from '../core/made.js';
import { cloudVolume, detailTexture, slopeTexture } from '../render/textures.js';
import { leafTexture, plants } from './foliage.js';
import { Level } from './level.js';
import { LevelView } from './view.js';
import baked from './bakes.js';
import book from './chase/legs.js';
import { rehearse } from './chase/Place.js';

// What every map is painted with, see ahead.js.
const SHARED = { detail: detailTexture, slopes: slopeTexture, clouds: cloudVolume, plants, leaves: leafTexture, needles: () => leafTexture(true) };

// What the page wants made: map `id`, or for a chase only what that shows of it. `have` are the names the page has. The
// shared things never go along. The page gets those first, even when it asked for the map before, and the next worker counts
// on them.
function make({ id, quality, line, have, chase }) {
  if (chase) rehearse(id, book, baked, quality);
  else {
    const view = new LevelView(new Level(COURSES[id], line));
    view.setQuality(quality);
    for (const mesh of view.batches.used(quality)) ask(mesh);
    for (const root of [view.root, view.fx]) root.traverse(ask);
  }
  const { things, buffers } = packed({ skip: [...have, ...Object.keys(SHARED)] });
  postMessage(things, buffers);
}

// A worker that builds one map with the game's own code and sends home what that made. What every map is painted with comes
// from the page (`start`), as far as that has it. It makes what the page `lacks` for both of them. Or it all comes from the
// worker before this one (`from`), which gives it away to its `heir` and ends.
let coming = null;
self.onmessage = ({ data }) => {
  const { start, lacks, from, heir, only } = data;
  if (start) {
    receive(start);
    for (const name of lacks) {
      SHARED[name]();
      postMessage({ shared: packed({ only: [name] }).things });
    }
  } else if (from) {
    // Should nothing come, it makes that itself.
    coming = new Promise((go) => { from.onmessage = (e) => { receive(e.data); go(); }; setTimeout(go, 3000); });
  } else if (heir) {
    const { things, buffers } = packed({ only });
    heir.postMessage(things, buffers);
    self.close();
  // The page only hears of an error that happens outside a promise.
  } else if (coming) coming.then(() => setTimeout(make, 0, data));
  else make(data);
};
