import { bannerArt } from './banners.js';
import { cloth } from './cloth.js';
import { face } from './face.js';
import { trail } from './trails.js';

const DRAW = {
  skin: (skin, { look, color }) => face({ look: { ...look, skin }, color }),
  crest: (crest, { look, color }) => face({ look: { ...look, crest }, color }),
  scarf: (scarf, { look, color }) => cloth({ look: { ...look, scarf }, color }),
  vapour: (id) => trail({ look: { vapour: id } }),
  banner: (id, who) => `<span class="good-sky">${bannerArt(id, who)}</span>`,
};

/** One thing to wear as a picture, on the pilot who looks at it. kind: one of KINDS in src/net/shop.js. who: { look, color }. */
export const picture = (kind, id, who) => DRAW[kind](id, who);
