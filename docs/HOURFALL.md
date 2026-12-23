# Hourfall

Race map 12, slug `hourfall`, biome `clock`. **Status: playable blockout, waiting for review.** The route, the rules and the light are real. The shapes and surfaces are placeholders.

## The idea

A clock the size of a mountain stands above the clouds. One race is one day. You start at dawn, climb through noon, fly upside down at dusk, fall through midnight, and come out of the clock face into the next morning.

Every other map is a place you fly through. In Hourfall the direction is the theme. Each stage moves along a different axis, and three of them need rules the game did not have.

| | Hourfall | Next highest |
| --- | --- | --- |
| Length | 6,284 m | 3,469 m, Vermilion Rush |
| Total climb | 844 m | 289 m, Neon Meridian |
| Highest point | 858 m | 222 m, Neon Meridian |
| Expert bot | 80 s | 44 s, Vermilion Rush |

## The run

| Metres | Stage | Hour | What you do |
| --- | --- | --- | --- |
| 0 to 474 | Along | Dawn | Red, blue, release. The whole course hangs in view above you |
| 474 to 1856 | Around | Morning | Swing round two planets, then just over a full lap of a captive sun that lifts you 92 m |
| 1856 to 2758 | Up | Noon | 600 m up the inside of the tower, round its axle, past eight clock hands |
| 2758 to 3765 | Over | Dusk | Gravity flips. Fly the street of a city that hangs from the sky |
| 3765 to 4537 | Down | Midnight | Fall 700 m through an hourglass onto a glowing dial |
| 4539 to 6284 | Home | Next dawn | Out of the clock face at full speed. Swing, flip, swing, finish above the start |

## New rules

| Rule | How it works | Where it lives |
| --- | --- | --- |
| Swing | Either hook takes hold of a planet. The rope does not reel you in, it whirls you round. Let go close to the way out for a clean release: 16 m/s and Flow. Hold too long and it lets go for you, with no bonus | `Run.#swing`, `Run.#fling` |
| Turnover | Between two rings gravity points up. The camera and the courier roll over with it, so left, right, up and down on the mouse still mean what they say | `flight.up`, `ChaseCamera.over` |
| Dial | The line stops in one place and goes on in another. You keep your speed, so a fall becomes a launch | `Track.leaps`, `Run.#leap` |
| Clock hands | They sweep the shaft on the race clock. A hit cuts your ropes and throws you sideways. It never ends a run | `Racer.#bat` |

The flight constants did not change. Bots fly the nine older maps exactly as before, at four skill levels.

## What the bots say

`node tools/stages.mjs` prints this again after any change. Each number is the average of 12 flights.

| Stage | Expert | Beginner | Verdict |
| --- | --- | --- | --- |
| Along | 5.4 s | 5.5 s | Fine. It is the warm-up |
| Around | 15.6 s | 17.3 s | Too safe. Even casual bots get 2.7 of 3 clean releases |
| Up | 16.6 s | 32.7 s | The hardest stage. Beginners fall 1.7 times, experts never |
| Over | 13.7 s | 20.4 s | Good |
| Down | 8.9 s | 9.0 s | A cutscene. Nobody hooks anything, and skill changes nothing |
| Home | 19.9 s | 20.4 s | Looks good, but skill changes nothing |

Bots do not look out for the clock hands, so a person who does will have an easier climb than these numbers say.

## What to improve before the final version

1. **Give the fall a game.** Slow the wind from 96 to 80 m/s and hang seven rings off the centre line. Each one you thread pushes you back to 98. A perfect fall gains up to about 1.7 s (estimate).
2. **Make swings a gamble.** Two release windows: a wide one that is safe, and a narrow one that throws you much harder. On the sun, let people hold on for a second lap to leave faster.
3. **Leave the tower halfway up.** Burst out through a broken wall, fly one lap round the outside in the open, and dive back in. That is the Stormcrown tower lap, at well over twice the height.
4. **Split the way home.** The high road keeps the two swings. The low road is a second, small dial that skips one of them and is easy to miss.
5. **Put a planet in the upside-down city.** The two new rules never meet today, and that stage is a plain slalom without them.
6. **Let midnight strike.** At a fixed race time the bell rolls rings of sound down the last straight, and you can surf them. The game already has waves, from Vermilion Rush.

## Known problems

- **Comfort.** The roll takes about half a second. Some people will feel sick. It needs a **Keep the view level** setting.
- **Race length.** The last call is 30 s after the first finisher. The slowest beginner bot arrives 49 s after an expert. In an online race with two people and four bots all six were home within 7 s. This map still needs a longer last call, about 45 s, for slow people.
- **Clouds.** From 400 m up you can see the cloud sea repeat.
- **Signs.** The map borrows a few from First Light. `tests/waymarks.test.mjs` fails for this map until it has its own set.
- **Rivals** do not roll over yet in the turned-over stretch. Only your own courier does.
- **Untested:** touch controls, Low and Ultra Low, and the memory of the race server, which peaks at 289 of 400 MB with eight maps.

## Build plan

Each step ends in a check, and nothing moves on until it passes.

| Step | What | Done when |
| --- | --- | --- |
| 1 | Merge `origin/master` once Atlantis is in: the Soar rename, the new lanterns, the canyon rework | All tests pass, older maps fly as before |
| 2 | The improvements you pick, still as a blockout | `tools/stages.mjs` shows a skill gap in every stage but the first. You fly it again |
| 3 | Materials and big pieces: white enamel, brass, blue dials. Tower, planets, hanging city, hourglass with real sand | Pictures of all six stages next to the other maps |
| 4 | Movement and sound: gears, hands with a shadow and a tick, bells, a song | Every sound credited, hands readable from below |
| 5 | Its own signs, hints for the three new rules, the comfort setting | A first-time player gets through without help |
| 6 | Low, Ultra Low and touch, on your phone | Frame time no worse than the canyon's |
| 7 | Online: rivals roll over, last call, wire version, server memory | A full race with eight people and bots, server under 400 MB |
| 8 | Menu picture, medals, README | `tools/solo.mjs` passes |

## Try it

```bash
npx vite --port 3121 --strictPort
```

Open `http://localhost:3121/?course=12` to fly it, or `http://localhost:3121/?course=12&auto=1` to watch an expert bot.
