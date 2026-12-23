# Mobile support

Goal: a player on a phone or tablet browser can fly every course with their thumbs, and can move and resize every control to suit their hands. Desktop play does not change.

## What was wrong

| Problem | Evidence | Fix |
| --- | --- | --- |
| Touch cannot fly | Input needs pointer lock, a mouse and WASD | On-screen hooks, stick, burst and a drag-to-aim layer |
| One layout cannot fit every hand | No control layout exists | Layout editor: drag to move, pinch or slide to resize |
| Portrait menus break | Logo cut off, courses 3 and 4 off screen, readouts overlap | Portrait layouts for every screen |
| Help text shows keys | "Hold LMB", "Enter", "Esc" | Touch icons replace key icons when you use touch |
| The picture is blurry | Low renders 253 lines on a 390 px tall phone | Each preset has a minimum line count on dense screens |
| Browser gestures interrupt play | Address bar, pinch zoom, text selection | Full screen, landscape lock, `touch-action: none` |

## How touch plays

1. Red hook sits under the left thumb and blue hook under the right thumb. Hold to reel, lift to let go.
2. A drag anywhere aims. A drag that starts on a hook or on Burst aims too, so a thumb never has to leave a hook to look.
3. The stick steers. Burst shows its charges.
4. Aim assist turns the view gently toward the next lantern while the thumb is still. It moves the camera only. Flight constants stay frozen.
5. The game follows the last device used. A touch shows the touch controls. A mouse click hides them.
6. In a race the Restart button opens the emotes, and the chat from there. A finger on the game closes the chat again. In the lobby and on the results a button with the last line opens it.

## Layout editor

Open it from **Settings** or from the pause menu.

- Drag a control to move it. It cannot leave the safe area.
- Pinch, drag the corner grip, or use the size slider to resize from 50% to 200%.
- One opacity slider covers all controls.
- Hide the controls you do not need. The two hooks, Burst and Pause always stay.
- The Flow and speed readouts move and resize too, so they never sit under a button.
- Three presets: Standard, Stick low, Left-handed.
- Landscape and portrait keep separate layouts.
- **Done** saves. **Cancel** restores what you had. **Reset** loads the Standard preset for the orientation on screen.

A place is `{ x, y, size, hidden }`. `x` and `y` are the centre in CSS pixels from the nearest safe edge, and a negative number counts from the right or bottom. A control in a corner therefore stays in that corner on every screen.

## Module contract

Units are CSS pixels. Colours, type and motion follow `src/ui/ui.css`.

### `src/ui/layout.js`, no DOM

```js
export const CONTROLS   // id -> { label, width, height, optional?, readout? }, sizes at size 1
// ids: left, right, stick, burst, pause, restart, gate, flow, speed
export const PRESETS    // standard | stick | lefty -> { landscape: Layout, portrait: Layout }
export const SIZE = { min: 0.5, max: 2 }
export const orientationOf = (w, h) => 'landscape' | 'portrait'
export function normalise(saved)            // anything -> complete, valid { landscape, portrait }
export function resolve(id, place, w, h)    // -> { x, y, width, height } centre, kept inside w by h
export function anchor(x, y, w, h)          // -> { x, y } signed offsets from the nearest edges
export function hit(layout, w, h, x, y)     // -> id of the nearest touchable control under the point, or null
```

### `src/ui/touch-art.js`

```js
export const touchIcon = (id) => svgString  // left, right, stick, burst, pause, restart, gate
```

### `src/ui/Touch.js`

```js
export class Touch {
  constructor({ onLook(dx, dy), onPress(action) })  // action: 'burst' | 'gate' | 'restart' | 'pause'
  el                                  // full-screen `.touch` layer, holds one [data-control] node per control
  state                               // { left, right, moveX, moveZ }, moves are -1..1, forward is +1
  setLayout(layouts, opacity)         // layouts as returned by normalise()
  update({ left, right, charges })    // lights the buttons from the game state
  release()                           // lifts every finger
}
```

`burst` fires when the finger lands. `gate`, `restart` and `pause` fire when it lifts inside the control.
Readouts live in the HUD as `[data-control="flow"]` and `[data-control="speed"]`. `setLayout` sets `--cx`, `--cy` and `--cs` on them.

### `src/ui/LayoutEditor.js`

```js
export class LayoutEditor {
  constructor({ onSave({ touchLayout, touchOpacity }), onClose() })
  el                                  // `.editor`, has class `on` while open
  isOpen
  open({ layouts, opacity })  cancel()
}
```

Markup the tests rely on: `.editor [data-control]`, `.is-selected`, `.grip`, `[data-act="save|cancel|reset|toggle"]`, `[data-preset]`, `input[name="size"]`, `input[name="opacity"]`.

### `src/ui/UI.js` additions

```js
ui.setInput('touch' | 'mouse')   // sets data-input on .soar-ui, everything else follows in CSS
ui.input                         // the current one
ui.touch  ui.editor
handlers.onLook(dx, dy)  handlers.onPress(action)
```

`[data-act="layout"]` opens the editor from the settings sheet and from the pause menu.

### New settings, in `DEFAULT_SETTINGS`

`touchSensitivity: 1`, `touchOpacity: 0.7`, `touchAssist: 0.5`, `haptics: true`, `orientation: 'landscape'`, `touchLayout: null`

## Checks

```bash
npm test
npx vite --port 3105 --strictPort
node tools/touch.mjs            # every check on emulated phones and tablets, --jobs 2 for fewer browsers at once
node tools/touch.mjs --android  # the same checks in Chrome on a connected Android device
node dev/race.check.mjs touch   # the race screens and the chat with a finger, see the top of the file
```
