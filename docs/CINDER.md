# Cinder Maw

Race map 6, slug `caldera`, biome `ember`. In through the mouth. Out through the top.

## Why it was rebuilt

Players called the first version dull. Bots flying it showed why:

- An expert finished in 42 s without the volcano ever touching them. The geysers stood beside the fast line, and the eruption came 3 s before the finish.
- Every stretch asked for the same thing over the same lake: hook, hook, hook, at one height.
- The volcano was scenery in the distance.

So the volcano is the course now. You see all of it from the start, and every part of the ride asks for something else.

## The run

| Metres | Where | What you do |
| --- | --- | --- |
| 0 to 370 | A ledge on the rim, 190 m above the lake | Jump, and dive straight into a vent |
| 370 to 1270 | The lake, with what the giants left in it | Leap from vent to vent without burning out |
| 1270 to 1460 | A ribcage, then a giant's face with burning eyes | Fly in between its teeth |
| 1460 to 1850 | The throat: winding, 60 m wide, lava falling from the roof | Quick hooks. Brush the falling lava to keep burning |
| 1850 to 2250 | The heart and the shaft over it | Let go. The mountain fires you 300 m straight up at 150 m/s |
| 2250 to 2620 | Above the ash, in gold light, among falling bombs | Hook a bomb and sling off it |
| 2620 to 3230 | Down through the ash, along a river of lava | A steep dive between two banks |
| 3230 to the finish | The lake again, with bombs coming down all round | Three more vents. The last one throws you through the finish |

## The rules

- **Vents** always burn, there is no beat to wait for. They give back half of the speed you fall in with (`bounce`), so diving harder throws you higher.
- **Fire makes you faster** (`BLAZE` in `Racer.js`). A vent, a curtain of lava, a bomb or skimming the lake sets you alight for 3.2 s. Reach the next fire before it goes out and it burns hotter, in four steps. Rivals above the usual top speed are drawn on fire too, without a word on the wire.
- **The shaft** is a `wild` wind, the only one that may pass the game's hard speed limit. It holds you in its middle, so a beginner gets the same ride as an expert.
- **The eruption** starts for each racer as they leave the mountain (`turn: { s }`), so nobody misses it and nobody sees it too early.

Six flights a skill, no rivals:

| Bot | Time | Falls |
| --- | --- | --- |
| Expert | 41.5 s | 0 |
| Good | 42.0 s | 0 |
| Casual | 46.1 s | 0.33 |
| Beginner | 50.8 s | 0.33 |

## How it is built

| File | Holds |
| --- | --- |
| `route.js` | The flown line and the mountain, both as plain maths. The race server reads it too |
| `course.js` | Vents, lanterns, rings, bombs and scenery along the line |
| `mountain.js` | The mountain's skin, the face and its teeth, the throat's path, the heart and the shaft |
| `wall.js` | The crater round the lake, and what Decor draws of the mountain |
| `river.js`, `falls.js` | The river in the chute, and all lava that falls or runs down rock |
| `breath.js` | The vents. Each swells as somebody falls towards it and bursts when they hit it |
| `shot.js` | The blast in the shaft |
| `burning.js` | Flames on racers, and the bombs |
| `sky.js`, `smoke.js`, `look.js` | The sky under the ash and the golden one above it |
| `lava.js`, `lake.js`, `surfaces.js` | Lava, the lake, rock, iron and bone |
| `lite.js` | Low and Ultra Low |

- Changing `route.js` or the props needs `node tools/pilot.mjs 6 --bake`, then `node tools/waymarks.mjs 6`.
- The textures are painted on the graphics card as the map opens. Their shaders hang in `decor.paint`, so the game readies them behind the cover. Without that the page stood still for up to 5.8 s.
- `tests/caldera.test.mjs` flies the map as a client with a slow line and fails if the race server refuses a ring to somebody the mountain has just shot out.

## What it costs

On an RTX 4060 laptop at 1280x720, against First Light in turns, at 13 places along the line.

| | High | Low |
| --- | --- | --- |
| Frame time | 0.84 to 1.10x | 0.73 to 1.36x (1.5 ms at worst) |
| Draw calls, worst place | 104 | 44 |
| Triangles, worst place | 823 thousand | 129 thousand |
