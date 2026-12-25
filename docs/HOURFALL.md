# Hourfall

Race map 12. Slug `hourfall`, biome `clock`, files in `src/world/maps/hourfall/`.

A clock the size of a mountain stands above the clouds. One race is one day. You start at dawn, climb through noon, fly upside down at dusk, fall through midnight, and come out of the clock face into the next morning. Every other map is a place you fly through. Here the direction is the theme, and each stage moves along a different axis.

| | Hourfall | Next highest |
| --- | --- | --- |
| Length | 7,140 m | 3,469 m, Vermilion Rush |
| Total climb | 797 m | 310 m, Atlantis |
| Highest point | 831 m | 222 m, Neon Meridian |
| Expert bot | 86 s | 46 s, Vermilion Rush |

## The run

| Metres | Stage | Hour | What you do |
| --- | --- | --- | --- |
| 0 to 474 | Along | Dawn | Red, blue, release. The whole course hangs in view above you |
| 474 to 1856 | Around | Morning | Whirl round two planets, then a full lap of a captive sun that lifts you 92 m |
| 1856 to 3342 | Up | Noon | Up the inside of the tower past the clock hands. The works block the shaft, so you leave through the wall, fly one lap outside and dive back in |
| 3342 to 4507 | Over | Dusk | Gravity flips. Follow the canal of a city that hangs from the sky, and swing round Saturn with the world turned over |
| 4507 to 5279 | Down | Midnight | Fall 700 m through an hourglass. Thread seven gold rings for speed |
| 5281 to 7140 | Home | Next dawn | Out of the clock face at the speed you fell with. High road round the Earth, or a second dial that skips it. Then a hamlet upside down, the Moon, and the bell |

## Rules only this map uses

| Rule | How it works | Where it lives |
| --- | --- | --- |
| Swing | Either hook takes hold of a planet, by the red and blue lantern in front of it, and the rope whirls you round it. A release near the way out is clean and gives 8 m/s. In the last 11 m before the rope snaps it is perfect: 26 m/s, held for two seconds, and a Burst. Hold on longer and it snaps, which costs Flow | `Run.#swing`, `Run.strain`, `Run.#fling` |
| Turnover | Between two rings gravity points up. The picture and the courier roll over, so the mouse still means what it says | `flight.up`, `ChaseCamera.over` |
| Dial | The line stops in one place and goes on in another. You keep your speed, so a fall becomes a launch | `Track.leaps`, `Run.#leap` |
| Second dial | Hangs 81 m off the line and takes you past the Earth. It saves an expert about 1.4 s | `level.dials`, `Run.#shortcut` |
| Clock hands | They sweep the shaft on the race clock. A hit cuts your ropes and throws you sideways. It never ends a run | `Racer.#bat` |
| Rings of sand | The wind in the glass is slow. Each ring you thread throws you on | `pads` with `dive` |
| Midnight | From 80.6 s the bell strikes every 2.8 s. Each stroke rolls down the last straight and carries you if it catches you | `waves` with `toll` |

A course says all of this as data, see `course.js`. The flight constants did not change. Bots fly maps 1 to 11 exactly as they did before, checked to the last digit at four skill levels.

## How people find the way

The map crosses over itself, so from almost anywhere you see places you only get to half a minute later. Whatever shows the way has to belong to the stretch you are on.

- **Band of light.** Chevrons run ahead of you along the way for 240 m, round every planet, up the shaft, out through the wall and back in. `course.ribbon` says where and in which colours, `src/world/ribbon.js` draws it. Any course can have one.
- **Lanterns on the planets.** A swing has a lantern of both colours, for either hand, that stays on your side of the planet (`LAMP` in `body.js`). A simulated newcomer who only goes by what is on the screen never got past the second planet without them. With them everyone gets home.
- **Signs, rings and lanterns** only show for the next 420 m (`sight`). A sign that does not show is not solid either.
- **Nothing beyond the hourglass** shows until you are through its dial, and the arrow over your head points at the dial, not through it (`Level.hidden`).
- **The tips** come in online races as well, until you have flown the map home alone or in two races.

## What makes it easier on people

- **Keep the view level** in Settings stops the picture from rolling over. Only the courier turns.
- The last call after the first finisher is 45 s here instead of 30, because the slowest arrive later on a long map.
- Nothing on the way ends a run except falling 95 m off the line. Falling costs about a second.
- On a swing the rail turns white-hot where a perfect release begins, and a hint says when to let go.

## What the bots say

`node tools/stages.mjs` prints this again after any change. Averages of 8 flights.

| Stage | Expert | Good | Casual | Beginner |
| --- | --- | --- | --- | --- |
| Along | 5.4 s | 5.4 s | 5.5 s | 5.5 s |
| Around | 16.1 s | 16.2 s | 16.3 s | 16.8 s |
| Up | 20.8 s | 21.5 s | 24.1 s | 27.0 s |
| Over | 14.1 s | 14.8 s | 15.0 s | 15.0 s |
| Down | 9.8 s | 9.9 s | 9.9 s | 10.7 s |
| Home | 20.1 s | 20.1 s | 21.4 s | 22.4 s |
| **All of it** | **86 s** | **88 s** | **92 s** | **97 s** |
| Rings missed of 27 | 0.4 | 1.3 | 2.7 | 6.7 |
| Perfect releases of 6 | 5.6 | 3.9 | 2.8 | 2.8 |
| Falls | 0 | 0 | 0 | 0 |

Bots do not look out for the clock hands, so a person who does will have an easier climb than these numbers say.

## How it is drawn

Everything is generated in code. One material, `hf_masonry`, draws all stone, brick, plaster, slate, brass, gilt, iron, enamel, glass, water and sand, so a whole building is one draw call. Each vertex says which of these it is.

| File | Draws |
| --- | --- |
| `route.js`, `course.js` | The line, and what stands and happens on it |
| `mason.js`, `masonry.js`, `lite.js` | The kit that lays stone, its material, and a plain one for Low |
| `tower.js`, `tower-view.js` | The tower, its shaft, hands, wheels and the great face |
| `houses.js`, `town.js`, `town-view.js` | Ten kinds of house, church, dome, gates, canal, and where they stand |
| `planets.js`, `orrery.js` | The planets and the machine that carries them. Run `node tools/hourfall-planets.mjs` to rebuild the WebP textures in `skins/` after changing the terrain shaders. |
| `portals.js`, `stage.js`, `stage-view.js` | Dials, veils, hourglass, bell, start, finish, far towers |
| `solids.js`, `body.js` | What you can hit |
| `heavens.js`, `look.js` | The day from dawn to dawn, by distance flown |

Big pieces go through `made()`, so a worker builds them behind the cover while the map loads.

## After a change

```bash
npm run bake -- 12 && node tools/waymarks.mjs 12
node tools/stages.mjs
node --test tests/hourfall.test.mjs tests/waymarks.test.mjs tests/courses.test.mjs
```

`http://localhost:3105/?course=12` flies it, and `?course=12&auto=1` lets an expert bot do it.
