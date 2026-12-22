# How the maps play, first review

By a fresh reviewer who built nothing and saw no builder notes, at c83680a. 24 to 40 flights per skill, a modelled newcomer who only hooks what is on screen, a search for the best possible line, the two worst findings repeated with a real mouse. Scripts: `tools/review/`. Scores: Neon Meridian 7, Cinder Maw 5 (about 7 with its ridge back), Azure Teeth 6.

Shared: an expert run takes 44.6 / 42.9 / 43.0 s, the length is right. One Burst is worth about 0.35 s. A leader 480 m out still wins 94% of races against bots.

## Neon Meridian

1. The Needle, s 640, traps beginners: 103 hits per 100 runs, 3.5 s lost each. Move it 12 m further right.
2. Tower `sk_drum` in the bend, s 3080: 63 to 68 hits per 100 runs. 14 m outward (+x). With 1, beginner time 63.9 to 56.9 s, falls 1.78 to 1.03.
3. Rings at 598 and 636 aim at the Needle. Move them left to r -14 and r -20 (untested).
4. Gate 2950 is off the natural line, 71% of good pilots pass 20 m left and 17 m high. r -8, u +8, radius 26.
5. The Cut pays too little at human skill, 9.6 against 10.1 s. Three wall hooks at y 8, 18, 30, ring radius 11. Count its gates.
6. Rings at 1724 and 1777 gain nothing. Second one from r 38 to r 28, kick 28.
7. Climb rings give under 0.1 s, the one at 2110 is hit without trying. Lift 20 to 32, r +-10.
8. Falling takes 3.2 s to `deathY` -80, and the baked line dips to y -77 at s 2700. Re-bake that dive to about y -35, then `deathY` -60.
9. Lanterns out of view: respawn at 2094 (49 degrees up), 2120 from the left, 2180 from the right, 620 from the right behind the Needle. Lower lantern 2125 by 6 m.
10. Capsule towers are solid up to 3.8 m in front of what is drawn.

Good: rings 812 to 888 gain 0.87 s, 398 to 472 gain 0.64 s but miss gate 470, rides pay 0.2 to 0.4 s.
Bold idea: the maglev crosses the finish straight once per race, on the clock. Catch it and it carries you over the line.

## Cinder Maw

1. Fixed since: Azure Teeth's `ridge` had replaced its ridge. Check that the ridge route now works (6.4 s in step with the geyser, 7.6 s out of step, 7.1 s round).
2. Death loops over the lava: a hesitant beginner falls 6.3 times, near s 640 and 1920, again right after respawning. Raise the line 8 m over s 450 to 900 and 1800 to 1960.
3. Geysers at 575 and 748 cannot be reached by normal play, 25 m out inside a wind that pulls you back. r 15, radius 11, on 1.8 s.
4. Same for 2925, 3030 and 3135.
5. Respawn at gate 1346: the next lantern, 1443, is 55 degrees left. Turn the line or add a lantern.
6. Respawn at gate 230: 0.8 falls, one late hook is lava. Updraught from s 300 instead of 380, a lantern at 368.
7. Gate 1990 at the tunnel mouth, 92% of casual pilots pass 10 m left and 12 m low. Radius 20, r -5, u -6.
8. The ridge route misses gate 1580. Count either way (`also`).
9. The geyser at 3252 is free, move it to r 14. The blast at 2310 whites out the next lantern, thin the flame.

Bold idea: the mountain erupts late in the race and every geyser blows twice as often, so the pack behind gets the fast line (`beat.then`).

## Azure Teeth

1. Hooking the dolphins drowns you, 79 of 79 full holds, 49% of short ones. Ride s 2236: u 14, r 20, speed 78, and `floor` about 8 m over the water.
2. Falls everywhere, the line is 13 to 20 m above death. Raise it 4 m (falls 2.42 to 1.13). A gentle updraught over s 210 to 1200 and 2000 to 3290 cuts them to 0.29.
3. Skimming did not pay. Fixed in the rules since (0.35 Flow a second, 6 m/s more top speed). Check that it now does.
4. The low road is excellent (7.7 against 8.8 s) and unmarked. An arrow and pennants at s 2360, count its two gates.
5. Three jets in the sinkhole are useless. Columns up to line height, r -9, lift 40.
6. Sinkhole view: the next lantern is 54 to 71 degrees off at s 1340 and 1460. Beginners hit the wall 58 times per 100 runs at 1480. An arrow sign at each.
7. Gate 1330, 88% of casual pilots pass 15 m right and 18 m low. r +8, u -9, radius 28.
8. The kite kills 22 to 78% of riders who hook it on the opening dive. u 20, r -18, speed 66: no falls, 0.4 s gained.
9. Flat from s 2280 to 3075. One low arch that forces a dive at s 2600.
10. The jet at 2390 fires for every good run. 14 m left.

Bold idea: a tidal wave rolls down the last 700 m. Stay on its face for top speed, or fly over it and lose it (`waves`).
