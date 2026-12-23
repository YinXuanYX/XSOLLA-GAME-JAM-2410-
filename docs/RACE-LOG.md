# Multiplayer build log

Kept while the user is away. Newest facts win. Contract: `docs/MULTIPLAYER.md`.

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
