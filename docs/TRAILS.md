# Trails

Goal: every courier leaves something beautiful behind in the air. Players choose it, others see it, and a race stays easy to read.

## What a player can choose

On the **Trail** tab of the Profile screen. While it is open the courier takes off and flies on the spot, so there is a trail to look at. Drag, Q and E turn them.

| Row | `look` | What there is |
| --- | --- | --- |
| Style | `trail` | Streaks, Silk, Comet, Blaze, Volt, Aurora, Stardust, Petals, Bubbles, None |
| Colours | `tint` | Matching, which follows the outfit, and nine gradients: Sunset, Ember, Gold, Meadow, Lagoon, Frost, Blossom, Midnight, Rainbow |
| Length | `reach` | Short 0.6 s, Medium 1.1 s, Long 1.7 s |

The ids are in `src/net/looks.js`. They are part of the look, so they are saved, follow the account and reach the other players like a skin does. Everybody starts with Streaks, Matching and Medium.

## What it does in flight

- It starts at the boots. A roll winds it up, because its sides turn with the body.
- It grows with speed. Flow makes it brighter and a Burst makes it flare. Below 9 m/s there is none.
- The air takes it along for a moment, petals more than light (`SWEPT`). Without that everything small would be past the camera within a tenth of a second.
- It fades in front of the camera: your own from 4 m, that of a rival from 12 m, so nobody is blinded by flying behind somebody.

## In a race

- Everyone sees the trail that a racer picked. **Matching** is the racer's colour there.
- From 55 m on it changes to the racer's colour, and beyond 130 m it is a plain line. So you can always tell from afar who is who.
- A trail shows where the slipstream is. That is why a rival with **None** still leaves Streaks: hiding it would be an advantage.
- Bots pick a style at random and stay in their own colour.

## How it is built

`src/actors/Trails.js` draws the trails of all eight racers in one draw call.

- A `Track` keeps the last 1.8 s of one racer as points, 40 a second: where the boots were, which way was right, how fast and how strong. `feed()` adds to it once a frame, with null while there is nobody to see. A jump that the speed does not explain begins a new trail.
- `Trails.update()` lays the points out, youngest first, where the air has taken them by now. That is all the page does. About 20 KB go to the graphics card for each frame.
- One small mesh is copied for every pair of neighbouring points: two strips and up to five cards. The vertex shader bends the strips along a smooth curve through the points and gives each style its shape. Cards are the sparks, stars, petals and bubbles. Where each one goes follows from when its point was left, so nothing has to keep track of them.
- The colours of a track are two rows of a small texture, one for each side of the body. `inks.js` has the gradients, and the swatches on the Profile screen use the same ones.
- The colour goes out premultiplied: `cover` hides what is behind, `light` is added. So a trail shows on a bright sky as well as in the dark.
- Low and Medium have fewer steps and cards. Ultra Low also does without the texture (`FLAT` in the shader).

```js
const trails = new Trails();                 // scene.add(trails.mesh)
trails.own, trails.tracks[1..7]              // yours, and those of the rivals
new Avatar({ trail: trails.own })            // `wear` and `setTeam` dress the trail too
avatar.tread(at, side)                       // where the boots are now, and which way is right
track.feed(dt, at, side, velocity, strength(speed, flow, burst), up)
trails.update()                              // once a frame, after everybody has moved
```

## Adding a style

1. Add its id at the end of `TRAILS`, before or after None does not matter for what is saved. Two lines of five are full, so the tab needs more room then.
2. Give it a line in `SWEPT` and `CARDS`, a shape in the vertex shader and its paint in the fragment shader.
3. Draw it flat in `src/ui/trail.js`.
4. `dev/avatar.html?sheet=turn&views=game,wake&over=trail` shows all of them side by side, in any light with `air=` and in any colours with `tint=`.

`tests/trails.test.mjs` checks how trails behave, `tests/looks.test.mjs` that they reach the others.
