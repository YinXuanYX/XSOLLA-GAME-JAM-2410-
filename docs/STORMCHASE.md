# Stormchase

Map 4 is a new course every time it is opened: 28 stretches from maps 1 to 11, joined by squalls, with the storm behind you. Restarting keeps the course. `?seed=VVB8Q` brings one back, `?maps=7,11` keeps it to a few maps.

## Always possible

`src/world/chase/legs.js` lists every stretch a chase may use. `tools/legs.mjs` makes that list: bots of four skills fly each stretch from the middle of the squall before it, further off its line than anybody can be there, and from every ring a fall can put you back at. A stretch that stops one of them is left out. A squall brings everybody to its middle, so any stretch can follow any other.

**After changing the route, solids, lanterns or rules of maps 1 to 11, or how flying works, run both:**

    node tools/legs.mjs                       # flies all stretches and writes the list, a few minutes
    node tools/chase.mjs --seeds 24 --from 1  # flies whole random chases, use another --from for others

A new list changes what a seed stands for, so it also needs a new `slot` for map 4 in `src/world/courses.js` and a new `VERSION` in `src/net/protocol.js`.

## Files

| File | What it does |
| --- | --- |
| `plan.js` | Draws a course from a seed and joins the stretches |
| `Chase.js` | The level the game flies: solids, rings, wind, storm |
| `Place.js`, `sights.js` | One stretch drawn by its own map's code, in that map's coordinates |
| `Scene.js` | Builds the next places in small steps while you fly and swaps them in the mist |
| `storm.js` | The storm and the squalls, marched as clouds |
| `lite.js` | The same for Low, painted once and laid on a shape |

The server redraws the course from the seed that comes with a run and flies the ghost through it. A run without its seed is refused.
