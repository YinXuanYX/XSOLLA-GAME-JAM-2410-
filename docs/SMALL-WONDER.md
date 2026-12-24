# Small Wonder

Race map 13, slug `house`, biome `home`. You are two centimetres tall, and somebody has left their toys out.

Four glass marbles set off with you and roll through the whole house, each at the pace of one medal. See the gold one ahead of you and you know where you stand, without a clock.

## Why this place

Every other map is somewhere vast. This one is somewhere you know, and it is only vast because you are not. A real metre is 80 units, so the table is a mesa, the stairs are a waterfall and the piano is a cathedral. It is the only map indoors: there is always a wall to hook, and the light comes in through windows.

## The run

| Metres | Where | What you do |
| --- | --- | --- |
| 0 to 640 | The loft: off the toy chest, through the castle of blocks, over the train | Bounce on the drum. Hook the first string and ride to the star over the stairs |
| 640 to 970 | The stairs | Let go. The draught takes you down |
| 970 to 1550 | The hall, along the runner | Quick swings, then hard round the post into the kitchen |
| 1550 to 2090 | The kitchen, over a breakfast nobody has cleared away | The toaster fires on a beat. The washing line runs beside the rings, faster |
| 2090 to 2460 | The parlour, round the sofas | A paper dart goes your way |
| 2460 to 2790 | In under the lid of the piano | Land on the strings. Each throws you on, a chord higher every time |
| 2790 to 3138 | Out through the garden door, into the sun | The last string ends behind the finish line. Hold on |

## What is only here

- **Marbles** are `rides` of kind `marble`. `marbles.js` puts them on a line of their own, down the run in the loft, two steps at a time down the stairs and over the floors. `PACE` has their times. They have to be the medals the game gives, which come from the time of the flown line, so a new bake means new numbers. `tests/house.test.mjs` says which.
- **Strings** are in `course.strings`. A lantern on a string hangs beside a plain one of the same colour, so nobody has to ride. Hook it and it runs away with you at up to 97 m/s for as long as you hold on. It takes a second to warm up, so a short tug is worth no more than any lantern. At the end, or when you let go after 0.9 s, it throws you on. Where a string leaves the line, the ring there has a second one on the string.
  - Where a lantern is on its string belongs to whoever holds it (`racer.zip`), so nobody pulls it away from anybody else.
  - The best bots take all three and are home three and a half seconds sooner. Weaker ones leave some out or lose their grip, and win a second.
- **Things that throw you** are `pads` of kinds `drum`, `toaster` and `strings`. The sound follows the kind, and the piano plays in the key of the song.

## How it looks like that

The light is path traced once, on the graphics card of whoever builds the map, and shipped as two pictures: `light.webp` for light from all around and `sun.webp` for how much sun gets there. Together 490 KB. Every surface owns a place in them. So there are soft shadows, colour that bleeds off the red runner and the dark under the sofa, on Low as well, and all for one look into a texture.

- What things are made of comes from 16 tiling pictures (wood, plaster, tiles, rugs, ...) that shaders in `stuff.js` draw when the map opens. Nothing to download. Each has a shader of its own, built side by side while the map is covered: one for all of them took 12 seconds.
- On High every room has a mirror picture taken from its middle, folded onto its walls, for all that shines. Sunbeams stand in the windows and dust hangs in them.
- Your eye gets used to a room. Coming out of the piano into the garden dazzles for a moment (`IRIS` in `plan.js`).
- A room is one mesh. Rooms you cannot see from where you are are not drawn (`SEEN` in `plan.js`).

## Changing it

| Changed | Then run |
| --- | --- |
| Anything that stands still in the house | `npx vite --port 3105 --strictPort` and `node tools/house-light.mjs`. It takes about a minute. A test fails until you do |
| The path, a lantern, a ring, a pad or something solid | `node tools/pilot.mjs --runs 8 --bake 13`, new times into `PACE`, then `node tools/waymarks.mjs 13` |
| `src/world/maps/house/look.js`, `material.js` or `stuff.js` | Nothing |

| File | Holds |
| --- | --- |
| `plan.js` | Sizes and places of rooms, windows, furniture and the sun |
| `route.js`, `course.js` | The way through, and the race on it |
| `kit.js` | Builds a room out of patches, each with its place in the light picture, and the simple shapes people bump into |
| `shell.js` | Walls, floors, windows, doors and stairs |
| `toys.js`, `passage.js`, `kitchen.js`, `piano.js`, `parlour.js`, `things.js`, `strings.js` | What stands in the rooms |
| `rooms.js` | Puts it all together, for the game, the server and the baker |
| `rules.js`, `marbles.js` | Strings and marbles |
| `moving.js` | All that moves: marbles, darts, toast, the train, the piano's strings |
| `decor.js`, `material.js`, `daylight.js`, `air.js`, `lite.js` | Drawing it. `lite.js` is Low |
