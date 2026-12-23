# Multiplayer build log

Kept while the user is away. Newest facts win. Contract: `docs/MULTIPLAYER.md`.

## Handover, Dec 23

Everything is merged into `multiplayer`: `race/fast`, `polish/skyline`, `polish/caldera`, `polish/lagoon`. Nothing is left on a side branch. 216 tests pass, it builds, and `tools/errors.mjs` finds no shader error on maps 1, 2, 3, 5, 6, 7 on High and Low. A live race passed on map 7 before the last merges, on map 5 just before the last two small ones, and on map 3 on Low with `--trouble`.

`master` got an early merge at 10:07 (e67fe01, pushed, not by this thread). It lacks the later work here and has not been checked for the faults listed under Traps.

### Left to do, most important first

1. **Azure Teeth, dolphins drown riders.** 0.9 falls per paid ride when last measured. Higher ring (u 14, r 20, speed 78) and `floor` about 8 m over the water.
2. **Speed.** Against course 1: Neon Meridian High 1.50x (limit 1.25x), Azure Teeth High 1.06 to 1.39x, Low 1.04 to 1.61x. All taken while other work used the GPU, so measure again on a quiet PC with `tools/versus.mjs`.
3. **Night express** on Neon Meridian (from 37 s, last straight): hooking it gains about 0 s, so it is no reward.
4. **Special stuff for the three original courses in races.** Not started. Idea: `pads` and `rides` in their course data, which solo ignores because it flies `Run`, not `Racer`. First Light: columns of warm rising air beside the climb (s 590 to 850) and in the last third. Stormcrown: brass rings on the open right side of the tower that lightning strikes on a `beat`. Moonwake: the whale as a ride on race time, a hook lantern under its belly, s 800 to 1330, clear of `arch3` at 1395. Needs drawing (one small `Toys` class), and the server's bots get it for free.
5. **Azure Teeth, not started:** tidal wave, the low arch at s 2600 (prefab `span` exists, not placed), sinkhole jets. Wall at s 1500 still costs beginners about 90 hits per 100 runs. Low is 257k triangles at s 2000 (limit 250k).
6. **Missed gates:** Cinder Maw 1948 (79% of casual pilots) and 3110 (63%). Neon Meridian 3180 (33% before it was widened).
7. **Second fresh review** of looks, play and the race mode, by someone who built none of it. The first is in `docs/reviews/`.
8. `new Level` takes 1.3 to 1.9 s for maps 6 and 7 on a busy PC (limit 1.5 s). New vote pictures for maps 5 and 6 (`tools/pictures.mjs`).

### Done since, on `wayfinding`

- Arrow signs on every course but Stormcrown, which had its own. `src/world/waymarks/` holds one set for each place, `npm run signs` decides where they stand. Run it after every `npm run bake`: a sign that ends up in the line fails `tests/waymarks.test.mjs`. They cost 3 to 5% of a frame on High and nothing measurable on Low.
- A small arrow over the player while the way on is out of view or they are stuck (`pointer.js`).
- Maps 5, 6 and 7 in the solo menu. `tools/solo.mjs` flies them from the menu and back.

### Nebula Reach, on `laiow/space-map`

- Map 8, `src/world/maps/cosmos/`: an asteroid belt, a dreadnought a kilometre long that you fly through, her fleet and a citadel. A course may now set `gravity`, see `docs/MULTIPLAYER.md`.
- The ship is built round the drawn line, so moving `path` in `route.js` moves her halls too. Then bake, place the signs and run `tests/cosmos.test.mjs`, which measures the bore, the fleet, the rides and the Low budget.
- Low is the whole map in ten meshes (`lite.js`) under a sky baked into one cube (`sky.js`): 42 calls and 122k triangles at worst, 0.83 to 0.98x course 1. High 0.59 to 0.82x. Measured in turns on an Intel HD 530.
- Boot on a slow graphics card can log `isReady` of undefined. `warmUp()` stops waiting after 9 s and throws its materials away while three still asks for them. Nothing breaks, and it was there before.

### Vermilion Rush, on `new-map`

- Map 9, `src/world/maps/canyon/`: a mesa, a slot canyon, a dam that breaks and the flood that follows you home. `docs/VERMILION.md` has the design, the flood's numbers and what each file holds.
- The first map to use `waves`. New for all maps: a wave's `depth` and `lead`, a ride with a fixed height `y`, and surfaces that take vertex colours, baked sun and baked ambient light.
- The water of Azure Teeth reads the shadow map with its depth bytes in the wrong order (`unpackDepth` in its shader), so its shadows flicker into grain in some places. The canyon's river has the right order. Azure Teeth was left as it is.
- The dev and preview servers fly their bots over the maps they loaded when the first room opened. After a change to a course, restart them, or every finish comes in as DNF.

### Never tested

The user's real phone, sound by ear, a deploy with nginx and systemd, Medium and Ultra pictures of the three new maps, memory after `dispose()` on the new decor.

### Traps

- A production build hides shader errors, and no test compiles shaders. Run `tools/errors.mjs` on a dev server after every change to a surface. It caught missing rock on Azure Teeth and missing grass.
- `settle()` draws one frame before the first `update`. Anything a map makes in `update` may not exist yet. That crashed Neon Meridian on High.
- `registerPrefab` names are shared by all maps.
- Timings are only worth something as short alternating turns: `tools/versus.mjs`.
- Stop a server by its exact port. A loose match on 3115 closed one of the user's own programs that listened on 53115.

## Rules for this run

- Branch `multiplayer`, or a branch off it. Never `master`. No push, no deploy. No questions until the user is back.
- Commits: one short lowercase line, no co-author.
- 16 GB PC, 8 GB GPU: at most one browser per worker, nothing left running.

## Priority from the user

Map graphics are the key focus: really detailed and realistic. And they must run well, above all on low graphics. Targets for low and ultra low at the worst point of the line: 60 draw calls, 250 thousand triangles, no slower than course 1.

Maps must also be fun, each with its own special mechanic:

| Map | Signature |
| --- | --- |
| Neon Meridian | Hook the maglev on its timetable, chain boost rings off the safe line |
| Cinder Maw | Geysers on a beat throw you onto a faster upper line, skimming the lava fills Flow |
| Azure Teeth | Skim the water for Flow, blowholes, leaping animals you can hook |
| Nebula Reach | Everything falls slowly, ships to hook, and a breech that fires you out of the dreadnought |

## Plan

1. [x] Scaffold: biomes, per-map modules, wire format, contract
2. [x] Client: Racer rules, prediction, rivals, items, podium, watching, reconnect
3. [x] Audio (`race/audio`, merged)
4. [x] Server and bots (`race/server`, merged). First real races pass: `tools/race.mjs`, also with `--trouble`
5. [x] Lobby, vote, HUD, results (`race/ui`, merged)
6. [x] Neon Meridian (`race/skyline`, merged). Low: 40 calls, 251k triangles. High 1.2 to 1.36x course 1
7. [x] Cinder Maw (`race/caldera`, merged). Low: 1.12x course 1, 56 calls, 223k triangles. High 1.0 to 1.3x
8. [x] Azure Teeth (`race/lagoon`, merged). Low about 1.1x course 1, 56 calls, 245k triangles. High 1.25x
9. [ ] Merge all, real races with `tools/race.mjs`, pictures for maps 1 to 3 in `public/maps`
9b. [x] Reviews of the mode itself. Break it: 2 critical, 7 major, 16 minor, all fixed, its tests are now `tests/server-fair.test.mjs` and `tests/break/`. Play it: fun 6, clarity 6. Problems 1 to 6 and 8 to 10 done, measured with `tools/matches.mjs`. Problem 7 done (11 s results, Ready skips them), additions 4 and 5 done (payback, three awards, cup story)
10. [ ] Unbiased review of the maps. Looks is in: `docs/reviews/looks-1.md` (high 7.5 / 7.5 / 8, low 6 / 6 / 5.5). Next: one worker per map takes both lists, looks and playability, Low first. How they play is in too: `docs/reviews/play-1.md` (7 / 5 / 6). The ridge clash it found is fixed. Performance still running: looks, playability, and performance (this one also fixes, branch `race/fast`)
11. [ ] Fix what they find, then a second fresh review of the fixes
12. [ ] Improvement backlog below
13. [ ] README, final report

## Workers

| Slice | Agent id | Worktree |
| --- | --- | --- |
| polish skyline, `polish/skyline` | a2aca7f5b0e4dc645 | .claude/worktrees/agent-a2aca7f5b0e4dc645 |
| polish caldera, `polish/caldera` | a78237e2626abf1cc | .claude/worktrees/agent-a78237e2626abf1cc |
| polish lagoon, `polish/lagoon` | ad43f71e307b318b2 | .claude/worktrees/agent-ad43f71e307b318b2 |
| performance, `race/fast` | a524da73c6d63ec95 | .claude/worktrees/agent-a524da73c6d63ec95 |

All five hit the usage limit at about 1:10 and were resumed at 5:47. Tell workers to be economical: five at once use up a five hour window in about an hour.

## Decisions

- Rivals pass through each other. Bumping over a network feels unfair at 80 m/s.
- The podium is its own floating stage, so it works on every map.
- No free text chat. Six emotes need no moderation.
- The solo menu keeps its four courses. The new maps are reached through a race. A private room with bots off is solo practice.

## Done since the reviews (Dec 23, second session)

- `race/fast` merged. Close rock: slope texture. Podium steps are clear of the tables. Map 7 raced in real browsers, ok. `--trouble` ok on Low.
- Low on the original courses: rock beds, basalt columns, haze in the colour of the sky behind it, a cloud sea lit from the sun's side, trees back (`groves`), no grey flash at rings. Same frame time as before (0.88 to 1.12x, `lowab.mjs` idea: many short alternating turns, mean of the best six).

## Improvement backlog

- Azure Teeth: falls at the needle, 2.6M triangles on shadow frames in the cave, low rock looks soft, sandbars look alike.
- Neon Meridian: high is up to 1.36x course 1 at s=2400, the Cut is brown and plain, the crown's letter ring reads as a plain band, gate 2950 is often missed.
- Cinder Maw: skimming takes a deliberate dive (line is 15 to 19 m up), ore buckets save little time, masonry on low is plain.
- Solo hero turned black when racer colours came in (fixed, tested). Look at solo again before the end.
- Music comes back instead of staying calm when you pause while watching after your own finish.
