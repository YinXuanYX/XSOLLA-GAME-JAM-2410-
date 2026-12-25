# Stormchase

Map 4 has no end. It strings stretches of all twelve other maps together, joined by squalls, with the storm behind you. It is another course every time it is opened. Restarting keeps the course. `?seed=VVB8Q` brings one back, `?maps=7,11` keeps it to a few maps.

Every map comes by once before any of them comes again, and never the same one twice in a row. The way winds back whenever it gets 5 km from where it began, because far out there are too few digits left to draw things steadily.

## The storm

It never wins by itself. `stormAt` in `src/game/run.js` says how fast it comes on.

| After | Speed |
| --- | --- |
| 0 s | 36 m/s |
| 77 s | 56 m/s, and from here on 1 m/s more every minute |
| 17 min | 72 m/s, and never more |

Where bots fly slower it is slower too. The best bot flies 76 m/s through a stretch and 94 in a squall, so good flying is always enough. It is never more than 330 m behind you.

It always comes from behind. On a lap round a tower or a planet a storm that stood on the course would be beside you or in your way, so there it comes round with you (`Storm.update` in `storm.js`).

**A fall costs 180 m of that at most.** The way back to the last ring can be 500 m long. Before this rule nearly every chase of bots that fly like people ended within three seconds of one fall. Whoever falls before the first ring starts afresh, 220 m ahead of the storm.

| Medal | Metres |
| --- | --- |
| Bronze | 2,500 |
| Silver | 5,000 |
| Gold | 10,000 |
| Author | 20,000 |

## Always possible

`src/world/chase/legs.js` lists every stretch a chase may use, 744 of them. `tools/legs.mjs` makes that list: bots of four skills fly each stretch from the middle of the squall before it, further off its line than anybody can be there, and from every ring a fall can put you back at. A stretch that stops one of them is left out. A squall brings everybody to its middle, so any stretch can follow any other.

**After changing the route, solids, lanterns or rules of any map, or how flying works, run both:**

    node tools/legs.mjs                       # flies all stretches and writes the list, two minutes
    node tools/chase.mjs --seeds 24 --from 1  # flies whole random chases, use another --from for others

A new list changes what a seed stands for, so it also needs a new `slot` for map 4 in `src/world/courses.js` and a new `VERSION` in `src/net/protocol.js`.

Most of the rules a race map has for itself stay at home, like rides, vents, strings and the hand that slaps. Swings round a planet and worlds turned over come along. A squall always sets you upright.

## Files

| File | What it does |
| --- | --- |
| `plan.js` | Draws one stretch after the other from a seed, for ever |
| `way.js` | Lays them down a few ahead of you and lets go of what lies behind. The course in memory is never longer than about 7 km |
| `Chase.js` | The level the game flies: solids, rings, wind, storm |
| `Place.js`, `sights.js` | One stretch drawn by its own map's code, in that map's coordinates |
| `clock.js`, `home.js` | The same for Hourfall and Small Wonder |
| `Scene.js` | Builds the next places in small steps while you fly and swaps them in the mist |
| `storm.js` | The storm and the squalls, marched as clouds |
| `lite.js` | The same for Low, painted once and laid on a shape |

`gates` and `motes` of the level only get longer, because a run goes by their numbers. Every other list holds what is near, so nothing may walk to a last stretch: there is none.

The server draws the course from the seed that comes with a run and flies the ghost through it, as far as that went. An hour of flying is 301 km and takes it 0.8 s on a PC. A run without its seed is refused. A ghost stops after three hours, and so does the distance that counts.

## No hitches

A place is built while you fly the one before it, so nothing on the page may take longer than a few milliseconds at a time. `game.state.view.decor.slow` lists the steps that took more than 6.

- **Shapes and pictures** that take long go through `made(name, build)`. A worker runs through a whole map once (`rehearse` in `Place.js`) and sends over what that made. Pictures that a material only asks for when it is first drawn have to be asked for there as well, because the worker never draws.
- **One worker makes one map**, then a fresh one takes over. What it has sent is gone on its side, and the game's code in it would still count on that. `tests/ahead.test.mjs` makes several maps in a row, some of them twice.
- **Shaders** that paint something once are listed in `BRUSHES` in `sights.js`. They are built while the worker is busy, and kept. A phone stands still for each. It builds those of the first two places before you start and the others in the squalls, which carry you anyway.
- **The first place stays**, for whoever starts over.
- **A sign** belongs to the stretch it stands on. The others are neither drawn nor solid, or they would point somewhere else.

## Working on a stretch

`npm run dev`, then `http://localhost:3000/?course=4&legs=12:1980-2840,1:300-1160&auto=1` flies exactly those stretches over and over, with a bot. In a build `legs` does nothing.
