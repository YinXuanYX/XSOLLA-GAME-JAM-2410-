# Vermilion Rush

Race map 9, slug `canyon`, biome `gorge`. The dam will not hold.

The dam changes how you race the second half. Stay high and swing around the bend, or let go over the flood, skim through a low ring and hook a lantern to vault back up.

## Why this place

The other maps float: islands, spires, towers, cones and teeth with nothing solid under you. This one has ground. You fly over it, down into it and between its walls, so almost everything within reach can be hooked, and a mistake over the first third lands you on sand instead of killing you.

Nebula Reach uses long gaps to teach you to let go and float. Here the reason to let go is below you. The same river that ends a run before the dam breaks can carry you around the horseshoe afterwards.

## The run

| Metres | Where | What you do |
| --- | --- | --- |
| 0 to 445 | The mesa: goblins, balloons, a stone arch to fly through | Hook a stunt plane, or a dust devil on its beat |
| 445 to 600 | The dive into the crack | Let go and ride the wind |
| 600 to 1250 | The slot: 40 m wide, 60 m deep, light coming over the rim | Quick taps. Any wall will do |
| 1250 to 1740 | The dam, all at once | Half a turn along its face. The outlets throw spray that lifts you |
| 1740 to 2160 | The gorge, with the river below | The flood overtakes you. Hook the wreckage on it |
| 2160 to 2770 | The horseshoe round a butte | Let go after the ring at 2088 m, ride through the low ring at 2360 m and vault out of the bend. Or stay up on the lanterns |
| 2770 to the finish | Under the natural bridge, then through the arch into the sun | The same choice again, with the low ring at 3046 m |

## The flood

- The dam breaks at 19 s of race time, as the leaders fly past its face. The first surge leaves 3 s later, so everyone meets water before the horseshoe. More follow at 29, 36 and 43 s, for those further back.
- Each surge runs at 98 m/s and carries two pieces of wreckage. They are `rides`, so you can hook them.
- Below 40 m on its front you are pushed along with a higher top speed, and the face holds you up.
- The crest you see runs `lead` metres (128) ahead of that push, so whoever surfs has it in view.
- Behind it the river stays 3.5 m higher and no longer kills. A slow fall is thrown back out with less speed and half the Flow (`toss`). A fast one is a ride.

## The ride

1. Let go of both hooks over the flood. Come down on it at 42 m/s or more along the river and it catches you (`RAPID` in `Racer.js`, `rapids` in `course.js`).
2. For 1.35 s it carries you at 95 m/s and round the bends. Looking and strafing pick your side of the river.
3. Hook anything before it ends and you vault: 30 m/s up, 12 more forward, and Flow. Wait and you only bounce. A Burst ends the ride too. One ride for each time you let go.

It works anywhere from 1800 to 3430 m. Two gates, at 2360 and 3046 m, have a second ring down on the water. Either ring opens the same checkpoint. The two nearly touch, so a rider who hooks early comes out through the high one and a rider who hooks late goes through the low one.

"Let go and ride the flood" shows once a split gate is the next one, and "Hook to vault out" during the ride. A fall takes about a second and a half, so letting go has to start right after the ring before.

Half of the bots dive and half stay high, by their seed. Averages over 20 bots on each route:

| Bot | Low route | High route | Flood against a dry river |
| --- | --- | --- | --- |
| Expert | 43.0 s | 43.8 s | -2.1 s |
| Good | 43.7 s | 44.8 s | -1.8 s |
| Casual | 46.1 s | 47.5 s | -0.7 s |
| Beginner | 51.3 s | 49.7 s | -3.8 s, and falls drop from 0.80 to 0.15 |

So the river is the faster way for whoever can hit it, and staying high is the safe one. `tests/canyon.test.mjs` fails when the flood helps the fast more than the slow, when a diving bot misses a low ring, or when the low route stops being the faster one.

## How it is built

| File | Holds |
| --- | --- |
| `route.js` | The flown line, and an axis for each of the two canyons |
| `land.js` | Each canyon as one sheet of points: columns along its axis, rows from the bed up the wall and out over the mesa |
| `portal.js` | The corner where the slot breaks into the gorge, carved out of the walls of both sheets |
| `stone.js` | Buttes, goblins, arches, the bridges, the boulders jammed in the slot and the start rock |
| `daylight.js` | Sky, sun and thrown light for every point of the land, worked out once when the map opens |
| `surfaces.js` | Sandstone, concrete, enamel and balloon silk |
| `dam.js`, `burst.js` | The dam, its loose blocks, the torrent and the spray |
| `river.js` | The river, and the flood that comes through it. `frontOf` says where each front is seen |
| `wreck.js` | What rides on the flood |
| `planes.js`, `craft.js` | The stunt planes, and how planes, balloons and the camp are built |
| `lite.js` | Low and Ultra Low |

- The shadow map reaches 150 m, and a canyon is lit mostly by its own walls. So every point also knows how much sun it gets and how much light the rock across from it throws back. That is where the glow in the slot comes from.
- Everything about the flood follows from race time alone, in the shaders too, so all screens agree without a word on the wire.
- Changing `route.js`, `land.js` or the props needs `npm run bake`, then `npm run signs`. `tests/canyon.test.mjs` checks that the line, the planes and the updraughts are clear of rock.

## What it costs

On an RTX 4060 laptop, against First Light in alternating turns.

| | High | Low |
| --- | --- | --- |
| Frame time | 0.87 to 1.08x | 0.73 to 1.13x |
| Draw calls, worst place | 151 | 64 |
| Triangles, worst place | 969 thousand | 282 thousand |
