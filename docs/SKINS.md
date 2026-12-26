# Skins

Goal: a skin is somebody else, not the same courier in another paint. You know it by its outline from behind, in flight, at the size of a thumb, and it still rewards a close look in the wardrobe.

## What there is

An **outfit** is a body of its own: helmet, back piece, materials, moving parts. Each comes in a few colours, and every one of those is a **skin** with an id in `src/net/looks.js`. Ids are saved and sent, so an id never changes its meaning.

| | Outfit | From behind | Moves or glows |
| --- | --- | --- | --- |
| <img src="../public/skins/courier.webp" width="72" alt=""> | Courier, in 14 dyes (six from the shop) | Coat tails, a cable drum for each hook | The core on the back, with Flow |
| <img src="../public/skins/shogun.webp" width="72" alt=""> | Shogun | Wide helmet, crescent, two crossed swords, skirt of plates | Eyes of the mask |
| <img src="../public/skins/orbit.webp" width="72" alt=""> | Orbit | Round helmet, life-support pack | Thrusters, with speed |
| <img src="../public/skins/vanguard.webp" width="72" alt=""> | Vanguard | Thruster wings, V-fin | Wings open and burn, with speed |
| <img src="../public/skins/molten.webp" width="72" alt=""> | Molten | Rock shoulders, spikes | Lava, with Flow. Stones circle round |
| <img src="../public/skins/astral.webp" width="72" alt=""> | Astral | Hood, long split robe, golden rings | A sky in the cloth, turning rings |
| <img src="../public/skins/drake.webp" width="72" alt=""> | Drake | Dragon wings, horns, tail | Wings fold, spread and beat |
| <img src="../public/skins/kitsune.webp" width="72" alt=""> | Kitsune | A fan of tails, tall ears | Tails sway, foxfire |
| <img src="../public/skins/clockwork.webp" width="72" alt=""> | Clockwork | A dial behind the head, a wind-up key | Key and gears, faster with speed |
| <img src="../public/skins/patches.webp" width="72" alt=""> | Patches | Round head and ears, a jar of honey on a knapsack | The propeller on the cap, with speed. Ears lie back in the wind |

## What makes one good

1. **One idea.** Say it in five words. Everything on the body serves it, and nothing is there because there was room.
2. **Outline first.** Look at it from behind, small and black. A head, shoulders and a back piece nobody else has. Then big shapes, then medium, then small. Leave calm areas between busy ones, about 60 to 30 to 10.
3. **Flight is the main view.** In flight the body lies flat, seen from behind and a little above: the back of the head, the back, the seat, the backs of the legs and the soles. Those need design and colour as much as the chest does.
4. **Layers.** Things lie on things: cloth, then padding, then plates, then trims, then fittings. Every plate has a thickness, a bevelled rim and a reason to stay on, like a strap, a rivet or a hinge.
5. **Three materials at least** that differ in shine: something dull, something satin, something that glints. One accent that glows, not five.
6. **Red is left and blue is right.** Always, because that is how the hooks work. Both show from behind on every outfit. See below.
7. **It moves.** Something swings, turns, opens or burns when the courier does.
8. No faces of skin. Everybody wears a helmet or a mask.

## The body

Metres. Y is up, feet on 0, the courier looks along -Z, so +X is their right. Everybody has the same skeleton in the same place (`src/actors/skeleton.js`), because the flying poses belong to it: shoulders at y 1.436 and 0.182 to the side, elbows 1.152, wrists 0.898, hips 0.965 and 0.092 to the side, knees 0.525, ankles 0.1, neck 1.485, head from 1.56 to 1.81. How thick things are is up to the outfit.

Every outfit has, from `models/parts.js`:

- `scarfWrap(b)`: the scarf round the neck. Its two loose ends start at (∓0.045, 1.512, 0.112) and stream over the back, so keep the space behind the neck free, up to 0.25 behind the chest. What sticks out further goes into `bumps` as a ball, `['chest', x, y, z from that bone, radius]`, and the scarf lies over it.
- `launcher(b, side)`: where the rope leaves the wrist, 0.07 outside of it at y 0.896.
- `hand(b)`: a hand that can close. It may be bigger or armoured, but it needs the same `gripL` bone.

Each outfit has a model in `src/actors/models/` and a matching entry in `src/actors/palettes.js` for its base colours and skins. The menus read the palettes directly so they can draw portraits before the models load. See `models/index.js` for the model fields and `models/shogun.js` for an example.

```js
b.add(part, paint, bones)      // one piece. bones: a name, or fn(v) returning ['thighL', 0.4, 'hips', 0.6]
b.both((side) => { ... })      // the left side, then the same mirrored. Always model the left, which is -X
b.apart(3, () => { ... })      // shade this on its own, for what hangs off the body or moves away from it (3 to 7)
```

- **Shapes:** `shapes.js` has lofts, tubes, lathes, plates, straps and blocks. `kit.js` has what armour needs: `panel` cuts a bevelled plate in any outline and bends it over a body, `trim` borders it, and there are strips, mouldings, prisms, gears, crystals, rocks, horns, feathers, locks of fur, studs, curls and sheets of cloth.
- **Drawings** are lists of [x, y] in metres. `onto(loft, angle, k)` lays one on a body like a sticker: angle 0 is the front, -PI/2 the left side, PI the back. `onBall` and `onFlat` do the same for heads and boards.
- **Bones:** `parts.js` has `armSkin`, `legSkin`, `bootSkin`, `torsoSkin` and `tailSkin` (the coat tails, for whatever hangs from the hips behind or beside). Shoulder pieces go on `padL`, which follows part of the arm's swing. What hangs in front of the thighs has to go with them, or the knees come through it.

## Paint

`[part, colour, roughness, metalness, glow, material]`

- **part** says what a skin may dye: `shell`, `suit`, `trim`, `boots`, `metal`, `visor`, `core`, and `left` and `right` for the two hook colours (`accent(side)` in `paint.js`). Tones of one part shift together, so paint it in tones of one colour.
- **material** is one of `fabrics.js`: cloth, knit, leather, strap, metal, lacquer, cord, scales, lava, cosmos, fur, filigree, panels, suit, porcelain, plush, glass, energy, flame, membrane, horn, feather. Write `'metal'` or `{ of: 'metal', twist: 0.4 }`. `node tools/looks.mjs out courier fabrics` shows all of them.
- White is `0xd8d6d0` or darker. Brighter than that it burns out in the sun. Black is `0x15161b` or lighter.
- A glow of 1 to 1.5 is a lamp, 3 to 4 is an eye. Glowing things follow Flow by themselves.

**Shell is the racer's colour.** In a race the whole shell of an outfit is dyed in the colour of the racer, and what glows leans to it. So at least 22% of what one sees from behind has to be shell or one of the two hook colours, and the outfit has to look right with an amber, violet or lime shell. The Shogun's silk and trousers are its shell.

**Colours** of an outfit are listed in `skins`. The first is as painted. The others say what differs, and should feel like another character: other values, not just another hue.

## What moves

`rig` puts bones where the outfit needs them and `moves` says how they move, see `moves.js`.

| Bones | For |
| --- | --- |
| `wing0L`, `wing1L`, `wing2L` | A wing of three joints on each side. Model it spread. `fold`, `sweep` and `open` are its poses for standing, speed and braking, and it beats by itself on a Burst |
| `rotor0`, `rotor1`, `rotor2` | Whatever spins, round x, y or z |
| `jetL`, `jetR` | Flames that grow from the place of the bone. Paint them with `flame` |
| `tail00L` to `tail12L` | The coat tails, or tails of fur with `moves.tails` |

How somebody stands in the dressing room and on the podium is theirs too: `STANCES` in `poses.js`. Who is in `HOVERS` floats a little above the ground.

## The flat drawing

`src/ui/helmets/<outfit>.js` draws the head for lists and leaderboards, 64 by 64, in flat shapes with the light from the left. It has to be known at 32 pixels.

## The dressing room

In Profile and Shop the courier stands on a stage above the clouds (`src/game/room.js`), and every skin has a sky of its own in `SKIES` there. `src/game/wardrobe.js` has the camera, which makes room for horns and halos. The cards show pictures from `public/skins`, one for each skin. After a change to an outfit take them again:

```bash
node tools/portraits.mjs patches patches-panda   # without names it takes all of them, in half a minute
```

## A new outfit

1. Its ids and names in `src/net/looks.js`, at the end. The server needs that file too.
2. The body in `src/actors/models/`, and its line in `models/index.js`.
3. The head in `src/ui/helmets/`, and its line in the `index.js` there.
4. A stance in `poses.js`, a sky for each colour in `room.js`, and the pictures.
5. The checks below.

## Budget

At most 55,000 triangles with the crest, better 45,000. `tools/looks.mjs` and the tests say when it is too much. Spend them on the head, the back and the shoulders, and few on what is hidden.

## Checks

```bash
NO_HMR=1 npx vite --port 3177 --strictPort --host 127.0.0.1
node tools/looks.mjs out shogun room,head,detail,flight,low,lowair,dark   # pictures in the game's own light
node tools/looks.mjs out shogun flight,lowair --more "team=2" --tag race  # in a racer's colour, 0 to 7
node tools/looks.mjs out shogun room --more "crest=horns" --tag horns     # with another crest
OUTFIT=shogun node --test tests/outfits.test.mjs
```

`dev/avatar.html` has more, see the top of `dev/avatar.js`: `?skin=shogun` plays all the moves, `?faces` shows the flat drawings.

## How it is drawn

- `bodies.js` builds a body once, with its shading and worn edges, and keeps it. One body is one draw call, whatever it is made of.
- That takes a tenth of a second on a fast computer and most of one on a phone, so `tailor.js` has a worker do it, in the lobby already for everybody who sits there.
- `materials.js` has the shader. It only contains the materials that the outfit wears, because every one of them makes it slower to build.
- Low has one colour for each point. What glows still glows there (`PLAIN_FABRIC_GLSL`), but fine patterns are gone. So the big shapes and their colours have to carry the design.
- Rivals farther off are rough copies with fewer triangles, and so is everybody on Low in flight. A point of a copy stands for all that was near it and takes the paint of what was put on last there. So add things from the inside out: body, cloth, plates, trims.
- On Low all rivals in one outfit share a draw call.
