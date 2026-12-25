import astral from './astral.js';
import clockwork from './clockwork.js';
import drake from './drake.js';
import kitsune from './kitsune.js';
import molten from './molten.js';
import orbit from './orbit.js';
import patches from './patches.js';
import shogun from './shogun.js';
import vanguard from './vanguard.js';

// The head of every outfit but the courier's, drawn flat from the front in a box of 64 by 64, for lists, leaderboards and
// banners. A drawing gets `c`, what dyes() in face.js mixed for this look, and `pen`, { fill, tone, both }. It has:
//   back(c, pen)    what stands behind the scarf, outline included
//   front(c, pen)   the head itself
//   crest(c, pen, side)   the right half of the crest that comes with the outfit, which is mirrored. The same as crest() of its
//                   model. side: `c.left` for this half and `c.right` for the other
//   fit             an SVG transform that puts the other crests on this head, if they do not sit right by themselves
// c has the plain colours in `dye`, by part, and strings ready to use: `metal`, `line` for outlines, `shell`, `rim`, `glass`,
// and for each side `left` and `right` with { light, dark, tip, shade, metal, line }. Light comes from the left. The
// courier's left is on the right. No ids, gradients or strokes on the whole, because many of these share a page.
export const HELMETS = { shogun, orbit, vanguard, molten, astral, drake, kitsune, clockwork, patches };
