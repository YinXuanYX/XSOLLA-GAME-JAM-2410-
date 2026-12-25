import astral from './astral.js';
import clockwork from './clockwork.js';
import courier from './courier.js';
import drake from './drake.js';
import kitsune from './kitsune.js';
import molten from './molten.js';
import orbit from './orbit.js';
import patches from './patches.js';
import shogun from './shogun.js';
import vanguard from './vanguard.js';

// The body of every outfit in src/net/looks.js, each in a file of its own. A model has:
//   base       the plain colour of each part it is painted with: { shell, suit, trim, boots, metal, visor, core }
//   skins      its colours by the id of the skin. Each part may have [colour, roughness times, metal plus, glow times, light of
//              its own], and what is left out stays as painted. `accents` have a finish but never a colour. `wash` is how much
//              of a racer's colour the shell takes on in a race. `fx` are the two colours of what glows or is inlaid: lava,
//              stars, flames, scrolls
//   build(b)   adds all but the crest to a Builder, see build.js
//   crest(b)   the crest that comes with it. Without one it wears the courier's wings
//   fit        where the other crests sit on its head: { size, shift, about }, see bodies.js
//   rig        bones that only it has, or has elsewhere: { name: [parent, x, y, z] }. The right side follows from the left
//   moves      how those bones move, see moves.js
//   bumps      balls that the scarf slides over, for what stands off the back: [bone, x, y, z from that bone, radius]
export const MODELS = { courier, shogun, orbit, vanguard, molten, astral, drake, kitsune, clockwork, patches };
