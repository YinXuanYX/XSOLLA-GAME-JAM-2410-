# Graphics options and performance

Goal: a strong PC gets the best-looking version of AERO-HOOK, and a weak laptop gets a smooth, readable one. The player can choose, and Auto chooses well for people who never open Settings.

## What is wrong today

- The frame is limited by the CPU, not the GPU. At 1920x1080 and at 960x540 a frame took the same time, with an RTX 4060 at about 25 to 45% load. `pipeline.render` took 5 to 16 ms of CPU time. A 165 Hz screen allows 6 ms in total.
- `Pipeline.render` walks the whole scene for the main pass, again for the FX layer, and again every other frame for shadows.
- Every placement in `src/world/view.js` is its own group with its own meshes, grass, trunks, leaves and rocks.
- `Pipeline.adapt` only lowers resolution. That blurs the picture without fixing a CPU limit.

## Part 1. Cut CPU work for every preset

1. Give transparent and glowing objects their own scene, so the FX pass never walks the level.
2. Batch static scenery. Merge or instance placements that share a surface, grouped in cells along the track so frustum culling still works. Surface shaders use world position, so geometry baked into world space looks the same.
3. Use simpler geometry for far islands, stacks, trees and vistas.
4. Skip shadow casters outside the shadow range before three looks at them.

Collision, hooks and the bot use `Level.solids`. Rendering changes must not touch it.

## Part 2. Presets

| | Ultra | High | Medium | Low |
| --- | --- | --- | --- | --- |
| Meant for | Strong desktop GPU | Gaming laptop | Older GPU | Integrated graphics |
| Render scale | 1.0, pixel ratio up to 2 | 1.0, up to 1.5 | 0.85, up to 1 | 0.65, up to 1 |
| Anti-aliasing | MSAA 4x + smoothing | MSAA 4x + smoothing | Smoothing only | Smoothing only |
| Shadows | 4096, every frame | 3072 | 2048, no far trees | 1024, near player and solids only |
| Clouds | Best march | Today's | Fewer steps | Cheapest that still reads as a sea |
| Ambient occlusion, sun shafts | On | On | Shafts only | Off |
| Grass, trees | More than today | Today's | Half, shorter range | Sparse, short range |
| View distance | Longest | Today's | Shorter | Shortest, hidden by haze |
| Motion blur, weather, particles | Full | Full | Reduced | Minimal |

- Ultra must look at least as good as the game does now.
- Low must still look like the same game. Sky, haze, colour, hero, lanterns, rings, motes, ropes and briars stay clear on every preset. Nothing a player can hook or die on may pop in closer than 350 m.

## Part 3. Settings screen

- Quality: Auto, Ultra, High, Medium, Low, Custom.
- Below it, individual rows: Render scale, Shadows, Clouds, Grass and trees, View distance, Effects, Motion blur. Changing one sets Quality to Custom.
- An optional FPS counter, off by default.
- Changes apply at once, from the title or from pause, without a reload and without losing the run.
- Old saves (`aerohook.v5`) keep working.

## Part 4. Auto

- Pick a starting preset from the GPU name and a short measurement at boot. Software rendering and integrated GPUs start on Low.
- While playing, if frames stay slow, find out which side is the limit. If less resolution does not help, step the preset down.
- Never flip back and forth. Step up at most once per session, and remember the result.
- Aim for the screen's refresh rate up to 120 fps, and accept a steady 60.

## Budgets

Timings on a shared laptop swing by 2x, so judge by counts. Measure with a committed `tools/perf.mjs` that reports draw calls, triangles, objects walked and CPU time for each preset on all four courses, at the same points each run. Record the baseline before changing anything.

| Worst point on any course, all passes | High | Low |
| --- | --- | --- |
| Draw calls | at most 150 | at most 70 |
| Triangles | at most 1.5 million | at most 300 thousand |
| Objects walked per frame | at least 60% fewer than the baseline | at least 80% fewer |

## Do not change

Flight constants, `src/core/flight.js`, course data, `baked.json`, audio, the rules in `src/game/run.js`, or the results of the bot. Add no dependencies.
