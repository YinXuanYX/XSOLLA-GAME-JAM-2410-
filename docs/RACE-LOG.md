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
8. [ ] Azure Teeth (`race/lagoon`)
9. [ ] Merge all, real races with `tools/race.mjs`, pictures for maps 1 to 3 in `public/maps`
9b. [ ] Reviews of the mode itself, running: break it (a1defe11dde35fd2f), play it (a2414c3ea6170270b)
10. [ ] Unbiased review by fresh agents who built nothing and get no builder notes: multiplayer feature, playability of each map, looks of each map
11. [ ] Fix what they find, then a second fresh review of the fixes
12. [ ] Improvement backlog below
13. [ ] README, final report

## Workers

| Slice | Agent id | Worktree |
| --- | --- | --- |
| lagoon | a65546afd039e31da | .claude/worktrees/agent-a65546afd039e31da |
| review: break it | a1defe11dde35fd2f | .claude/worktrees/agent-a1defe11dde35fd2f |
| review: play it | a2414c3ea6170270b | .claude/worktrees/agent-a2414c3ea6170270b |

All five hit the usage limit at about 1:10 and were resumed at 5:47. Tell workers to be economical: five at once use up a five hour window in about an hour.

## Decisions

- Rivals pass through each other. Bumping over a network feels unfair at 80 m/s.
- The podium is its own floating stage, so it works on every map.
- No free text chat. Six emotes need no moderation.
- The solo menu keeps its four courses. The new maps are reached through a race. A private room with bots off is solo practice.

## Improvement backlog

- Neon Meridian: high is up to 1.36x course 1 at s=2400, the Cut is brown and plain, the crown's letter ring reads as a plain band, gate 2950 is often missed.
- Cinder Maw: skimming takes a deliberate dive (line is 15 to 19 m up), ore buckets save little time, masonry on low is plain.
- On a sideways phone the results tables cover part of the second and third podium steps.
- Solo hero turned black when racer colours came in (fixed, tested). Look at solo again before the end.
- Music comes back instead of staying calm when you pause while watching after your own finish.
