# Vermilion Rush

Race map 9, slug `canyon`, biome `gorge`. The dam will not hold.

Goal: a map that feels like a real place, plays unlike the others, and has one moment everybody talks about afterwards.

## Why this place

The other maps float: islands, spires, towers, cones and teeth with nothing solid under you. This one has ground. You fly over it, down into it and between its walls, so almost everything within reach can be hooked, and a mistake over the first third lands you on sand instead of killing you.

The race rules already had `waves`, a front that rolls down a course, and no map used it. A dam gives it a reason.

## The run

| Metres | Where | What you do |
| --- | --- | --- |
| 0 to 445 | The mesa: goblins, balloons, a stone arch to fly through | Hook a stunt plane, or a dust devil on its beat |
| 445 to 600 | The dive into the crack | Let go and ride the wind |
| 600 to 1250 | The slot: 40 m wide, 60 m deep, light coming over the rim | Quick taps. Any wall will do |
| 1250 to 1740 | The dam, all at once | Half a turn along its face. The outlets throw spray that lifts you |
| 1740 to 2160 | The gorge, with the river below | Low and fast |
| 2160 to 2770 | The horseshoe round a butte | One long bend, 180 degrees |
| 2770 to 3467 | Under the natural bridge, then out through the arch into the sun | Ride the flood home |

An expert run takes 43 s.

## The flood

- The dam goes at 19 s of race time, right as the leaders fly past its face. It cracks for seven seconds before that. The water needs six more to fill the basin.
- Its front sets out at 25 s and runs at 93 m/s, a little faster than anyone can fly. It reaches the leaders on the last straight and everyone else sooner.
- Below 46 m on its front you are carried, with a higher top speed, and the face holds you up. Higher than that nothing happens.
- The crest you see runs `lead` metres (128) ahead of the part that carries you. Without that the leaders would ride a flood they never see, because it would always be behind them.
- Wreckage rides on the crest: a tree, a slab of the dam and a boat. They are `rides`, so you can hook them.
- Behind the front the river stays 3.5 m higher, and it no longer kills. Whoever falls in is thrown back out, slower and with half their Flow (`toss`).
- Three more surges follow at 32, 39 and 46 s, for those who are not past the dam yet.
- Measured with 20 bots of each skill against a dry river: expert -1.6 s, good -1.9, casual -1.8, beginner -3.4, and beginners fall 0.6 times less. `tests/canyon.test.mjs` fails when the flood helps the fast more than the slow. The first version did: it drowned beginners.
- A rumble and a warning come when it is 150 m behind you.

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
