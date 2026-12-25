# Small Wonder

Race map 13, slug `house`, biome `home`. You are two centimetres tall, and somebody has left their toys out.

8.9 km, the longest race in the game: three through the house, six round the garden behind it. Four glass marbles set off with you and roll all the way, each at the pace of one medal. See the gold one ahead of you and you know where you stand, without a clock.

## Why this place

Every other map is somewhere vast. This one is somewhere you know, and it is only vast because you are not. A real metre is 80 units, so the table is a mesa, the stairs are a waterfall and the piano is a cathedral. It is the only map indoors: there is always a wall to hook, and the light comes in through windows. Then the garden door opens and an oak stands there, fourteen metres high, which to you is over a kilometre.

## The run

| Metres | Where | What you do |
| --- | --- | --- |
| 0 to 640 | The loft: off the toy chest, through the castle of blocks, over the train | Bounce on the drum. Hook the first string and ride to the star over the stairs |
| 640 to 1240 | The stairs | Let go at the star. The wind takes you down and round one wide bend, and you steer through the soap bubbles |
| 1240 to 1710 | The hall, along the runner | Quick swings, then hard round the post into the kitchen |
| 1710 to 2130 | The kitchen, over a breakfast nobody has cleared away | The toaster fires on a beat. The washing line runs beside the rings, faster |
| 2130 to 2580 | The parlour, round the sofas | A paper dart goes your way |
| 2580 to 2800 | In under the lid of the piano | Land on the strings. Each throws you on, a chord higher every time |
| 2800 to 3360 | Out through the garden door, over the terrace | The last string ends at the bird table |
| 3360 to 4160 | The long grass, between poppies and cornflowers | Bounce on the toadstools, or hook a bumblebee. A charm of goldfinches comes along |
| 4160 to 4790 | Through a hollow log, over the roots | |
| 4790 to 6020 | Once and a quarter round the oak, up into its crown | Hook the red and blue lantern on the trunk for one long swing, then lantern by lantern. Let go at the white lights |
| 6020 to 6550 | Along the great limb and through the tree house | A robin carries the next lantern. Hook it and hold on |
| 6550 to 7300 | Down to the pond | The wind again, with the winged seeds of a sycamore to steer through |
| 7300 to 8000 | Over the pond, under the willow and the bridge | Stay low. Touch the water and you skip. A dragonfly goes your way |
| 8000 to 8875 | Home along the border | The sprinkler throws you while it is on. Fly through the bells, each a step higher, to the picnic |

## Round the oak

The oak hides the way round it, so this is where people used to get stuck.

- The swing's circle is 150 m wide and a hook usually flies 104 m, so its rope is longer (`reach` in `course.js`). It holds from the last lantern before the oak, all the way round and from the ground.
- A tape in the colours of the signs shows the way from the log to the crown (`course.ribbon`).
- Whoever drops 110 m below the line is back at the last ring (`fall`). Only the climb round the oak is that high over the ground.

## What is only here

- **Marbles** are `rides` of kind `marble`. `marbles.js` puts them on a line of their own, down the run in the loft, two steps at a time down the stairs, over the floors, through the log, round the foot of the oak and over the bridge. `PACE` has their times. They have to be the medals the game gives, which come from the time of the flown line, so a new bake means new numbers. `tests/house.test.mjs` says which.
- **Strings** are in `course.strings`. A lantern on a string hangs beside a plain one of the same colour, so nobody has to ride. Hook it and it runs away with you at up to 97 m/s for as long as you hold on. It takes a second to warm up, so a short tug is worth no more than any lantern. At the end, or when you let go after 0.9 s, it throws you on. Where a string leaves the line, the ring there has a second one on the string.
  - Where a lantern is on its string belongs to whoever holds it (`racer.zip`), so nobody pulls it away from anybody else.
  - The fourth is no string at all: a robin carries the lantern (`bird` in `strings.js`), and flies on without you when you let go.
  - The best bots take all of them. Weaker ones leave some out or lose their grip.
- **Things that throw you** are `pads`: `drum`, `toaster`, `strings`, `bubble`, `stool`, `seed`, `sprinkler` and `bell`. The sound follows the kind, and the piano, the bells and the pond play in the key of the song.
- **The wind** down the stairs and to the pond is a `current` with `carry`: it brings you up to speed, turns your view round the bend with you and leaves the steering to you.
- **The pond** is as hard as stone when you come down on it fast, so you skip (`SKIP` in `rules.js`). Each skip is lower than the last and gives a little Flow.

## How it looks like that

The light is path traced once, on the graphics card of whoever builds the map, and shipped as two pictures: `light.webp` for light from all around and `sun.webp` for how much sun gets there. Together 490 KB. Every surface owns a place in them. So there are soft shadows, colour that bleeds off the red runner and the dark under the sofa, on Low as well, and all for one look into a texture.

- What things are made of comes from 16 tiling pictures (wood, plaster, tiles, rugs, ...) that shaders in `stuff.js` draw when the map opens. Nothing to download. Each has a shader of its own, built side by side while the map is covered: one for all of them took 12 seconds.
- On High every room has a mirror picture taken from its middle, folded onto its walls, for all that shines. Sunbeams stand in the windows and dust hangs in them.
- Your eye gets used to a room. Coming out of the piano into the garden dazzles for a moment (`IRIS` in `plan.js`).
- Rooms you cannot see from where you are are not drawn (`SEEN` in `plan.js`), and of the others only the pieces in view. From far out in the garden Low draws no room at all, but panes in the front of the house (`front` in `garden/view.js`).

## The garden

It has no light picture. The sun stands still, so its shadows are drawn once when the map opens, as the sun sees the garden (`castYard` in `garden/shade.js`), and everything out there reads that picture. It costs one look on Low (four on bark and wood, where you would see the grain) and four on High, for a shadow from every leaf.

- **Trees** grow in `garden/trees.js`: limbs, and the places where leaves sit. What you bump into and what you see come from the same function, `barked`, folds and all, so nobody sinks into bark. Limbs and roots are shut at their ends and so is the wall of the hollow log. An open end is a trap: people fly in and never come out. Nothing grows into the way, and nothing into the tree house.
- **Flowers** are picked out one by one every frame, near ones in full and far ones lean, so a whole meadow is two draws for each kind. They bend out of the way between your eye and you, or a poppy would fill the screen.
- **The ground** you see and the one you stand on have the same corners (`SODS` in `garden/plan.js`).
- **Grass** is three carpets that go along with you, each in the hole of the next.
- **Sunbeams** (`garden/rays.js`, not on Low) walk through a soft copy of the sun's picture.
- **Birds** are of five kinds, with painted plumage and wings of real feathers (`garden/plumage.js`). `garden/wings.js` says what they do: flocks that circle, others that sit until you come close and fly beside you, and some that only watch from the string of lights. They keep out of your face, a test makes sure.
- From inside the house, only what can be seen through the garden door and two windows is drawn (`garden/outlook.js`).

## Changing it

| Changed | Then run |
| --- | --- |
| Anything that stands still in the house | `npx vite --port 3105 --strictPort` and `node tools/house-light.mjs`. It takes about a minute. A test fails until you do |
| The path, a lantern, a ring, a pad or something solid | `node tools/pilot.mjs --runs 8 --bake 13`, new times into `PACE`, then `node tools/waymarks.mjs 13`. A new `slot` too, if it has been released since |
| Anything in `garden/` that only shows | Nothing |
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
| `draught.js` | Soap bubbles and scraps in the wind down the stairs |
| `parts.js` | Cuts a room into pieces, so that what is out of sight is not drawn |
| `decor.js`, `material.js`, `daylight.js`, `air.js`, `lite.js` | Drawing it. `lite.js` is Low |
| `garden/plan.js` | Sizes and places of all that is in the garden, and how the ground lies |
| `garden/things.js`, `garden/solids.js` | The log, the tree house, the bridge and the rest, and what of the garden can be touched |
| `garden/paint.js`, `flora.js`, `meadow.js`, `land.js`, `bells.js`, `view.js` | Bark and leaves, trees, flowers and grass, ground and water, the bellflowers, and all of it together |
| `garden/insects.js` | Bees, dragonflies, butterflies and seeds |
