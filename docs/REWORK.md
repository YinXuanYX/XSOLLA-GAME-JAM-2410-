# Soar rework

Goal: keep the flying, replace everything around it. The levels, gameplay and graphics must be good enough that a stranger keeps playing.

## What was wrong

| Problem | Evidence | Fix |
| --- | --- | --- |
| You cannot see the level | Black geometry, black sky, black fog | Daylight, storm and moonlit skies. Every solid reads against bright haze. |
| You cannot tell what is hookable | Everything is the same slab | Red and blue sky-lanterns mark the line. Any solid still works. |
| Layouts are random | Chunks are rolled from a seed and block the centre lane | Authored courses. A bot flies each one with the real physics before it ships. |
| One mistake ends the run | No checkpoints | Gates are checkpoints. A fall costs about two seconds. |
| Nothing to do between hooks | Only "reach the end" | Colour sync, motes, near misses and gates build Flow. Flow pays for Burst. |
| Feel depends on the monitor | Pull force was applied per frame: 33 m/s after 0.6 s at 60 Hz, 77 m/s at 165 Hz | Fixed 120 Hz simulation with interpolated drawing, tuned to the 165 Hz feel. A 60 Hz screen and a 165 Hz screen now fly the same arcs. |

## Pillars

1. Flight is frozen. Pull 159.5 m/s2 single, 103.7 per hook dual, tension 23.4, strafe 38.5, gravity 24, damping 0.08, soft cap 75 m/s.
2. The next move is always visible. The next lantern is in view and lit before you need it.
3. Failure is cheap. Death to flying again takes less than one second.
4. Every second has a reward: a mote, a gate, a sync, a near miss, a view.
5. Models and textures are generated in code. Sounds and music are recordings, never synthesized, and each one is credited in `CREDITS.md`.

## Courses

| # | Name | Place | Idea |
| --- | --- | --- | --- |
| 1 | First Light | Grass islands and marble ruins at dawn | Learn the red/blue rhythm, then arches, a waterfall dive and a temple finish |
| 2 | Stormcrown | Basalt spires in a violet storm | Fly straight in, take two left-hand laps up one giant tower, drop, then straight on. Marquee arrows mark every turn |
| 3 | Moonwake | Snow, crystal and aurora by moonlight | Tight crystal caves, moving lanterns, a ride beside the whale |
| 4 | Stormchase | Endless, day turns to night | A storm wall hunts you. Distance is the score. |

## Module contract

Units are metres and seconds. Y is up. Forward at yaw 0 is -Z. `three` is r160. Modules never import `main.js`. The only files loaded at run time are in `public`.

### `src/core/made.js`

```js
export const rockTile = () => made('rock tile', () => { ... return texture; });
```

A map takes seconds to work out on a phone, and the page must not stand still for it. So a worker (`src/world/maker.js`) builds the map with the game's own code before it is opened, and sends home everything that went through `made(name, build)`. The game then runs the same code and finds it all ready. Without a worker it builds the map itself.

- Put anything that takes more than a few milliseconds and depends only on the code through `made`. Prefabs go through it on their own.
- One name, one result, in the whole game.
- The result can hold geometry, data textures, typed arrays, three's vectors, matrices, boxes and colours, and plain data. A function, material or mesh in it means it cannot travel, and the page builds it after all.
- The code runs in a worker, so it has no `document`.
- `node tools/switch.mjs 9` shows how a map change feels on a slow computer.

### `src/audio/AudioEngine.js`

```js
export class AudioEngine {
  unlock()                         // first user gesture, idempotent
  setMood(mood)                    // 'menu' | 'dawn' | 'storm' | 'night', crossfades to that place's song and ambience
  setVolumes({ master, music, sfx })   // each 0..1
  update(dt, { speed, flow, left, right, altitude, state })
  // speed 0..95 m/s, flow 0..1, left/right: hook is reeling, altitude above the cloud sea,
  // state: 'menu' | 'ready' | 'running' | 'paused' | 'dead' | 'finished'
  hookFire(side)  hookHit(side, { sync })  hookRelease(side, speed)
  gate(index, total)  mote(chain)  burst()  nearMiss(strength)
  crash()  fall()  respawn()  finish(medal)   // medal: 'author'|'gold'|'silver'|'bronze'|'none'
  thunder(delaySeconds, distance)  uiMove()  uiSelect()
}
```

### `src/actors/Avatar.js`

```js
export class Avatar {
  constructor({ ghost = false } = {})
  object3D        // THREE.Group for the body
  worldObjects    // Object3D[] simulated in world space (scarf, trails)
  reset(position, yaw)
  setVisible(on)
  update(dt, { position, velocity, yaw, pitch, hooks, grounded, flow, burst })
  // hooks: { left: { active, anchor: Vector3 }, right: {...} }, flow 0..1, burst 0..1 decaying
  getMuzzle(side, outVector3)   // world position of that wrist launcher
}
```

### `src/world/setpieces.js`

```js
export function createWhale()       // { object3D, update(dt, time) }  about 90 m long, faces -Z
export function createAirship()     // { object3D, update(dt, time), collider: BufferGeometry }  about 45 m long
export function createBirds(count)  // { object3D, update(dt, time) }  flock inside a 60 m sphere
export function createColossus()    // { geometry, material, collider }  ruined stone giant, 80 m tall, base at y=0
```

### `src/ui/UI.js`

```js
export class UI {
  constructor(handlers)   // { onStart(courseId), onRestart(), onResume(), onMenu(), onSettings(settings), onHover(), onSelect() }
  showMenu({ courses, records, settings })     // records[courseId] = { best, medal } | undefined
  showGame(course)        // hides menus, shows the HUD
  showPause()  showResults(result)
  // result: { course, time, best, isBest, medal, nextMedal: { name, time } | null, review: { against, parts: [{ time, delta, lost, falls }] } | null,
  //           topSpeed, bestFlow, falls, motes, totalMotes, distance, nextCourseId }
  update(dt, hud)
  // hud: { time, speed, flow, charges, maxCharges, gate, totalGates, distance, threat, best,
  //        left, right, target: { locked, x, y, side, sync, distance, kind } }   x,y in CSS pixels
  split({ delta, index, total })   // delta seconds against best, or null
  toast(text, tone)                // tone: 'sync' | 'near' | 'flow' | 'warn' | 'info'
  hint(text | null)                // onboarding prompt, may contain <kbd>
  veil(on)                         // quick cover used by respawn
}
```
