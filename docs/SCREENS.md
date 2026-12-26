# Start, readouts, results and controller

Goal: a player is in the menu at once, sees in flight whether this run is a good one, and learns from the results where the next one can be faster. Flying itself, the routes, the medal times and the race rules stay as they are.

## What was wrong

| Problem | Evidence | Fix |
| --- | --- | --- |
| The title comes late | 5 to 7 s on a gaming laptop, 41 s on a slow one, because the whole world was made first | The menus start alone, the world follows behind them |
| No word on how a run goes | Only the clock. The first split comes at the first gate | The live gap or the medal pace under the clock |
| You do not know where you are on a course | A row of dashes, all alike | A bar with the gates where they are, you and your ghost |
| A course is picked by its name | The cards had no picture | A wall of pictures, with medal, length and best time |
| The results are a list of numbers | 10 to 29 rows. On long maps they pushed the medal off the screen | One chart, and one sentence with the most important part |
| Keys are fixed, and a controller does nothing | | Every key can change, and a controller plays all of it |

## Start in two steps

`index.html` loads `src/start.js` for the menus, saves, accounts, friends and controller. Together they need about 146 KiB of gzipped JavaScript. Once the browser paints the title it loads `src/main.js`, which builds the world.

- Whatever a player asks for before the world is there waits in line: a map, a lobby, the wardrobe. A picked map gets its cover at once.
- `main.js` takes over with `take(handlers)`. From then on every call goes straight to the game.
- The menus draw the outfits using colours from `src/actors/palettes.js`. The 3D models and Three.js load with the world.
- The course select needs names, medals and lengths, but not the maps. `tools/cards.mjs` works them out when the page is built and hands them over as `virtual:course-cards`. Restart the dev server after changing a course.
- Somebody who comes by a link to a map, a lobby or a party does not see the title first.

| Until the menus answer | Before | Now |
| --- | --- | --- |
| Gaming laptop, first visit | 5.2 to 6.7 s | 0.3 to 0.6 s |
| Slow laptop (CPU and network held back) | 41 s | 1.5 s |

`node tools/start.mjs` checks all of this.

## In flight

- **Live gap.** Against your best run it is the time the ghost needed to get where you are now, so it changes with every metre and not only at gates. Without a best run it says which medal you are on the way to.
- **Medal pace.** The bot flew every course once more, and `tools/pace.mjs` wrote down how its time spreads over the way (`src/world/pace.js`). Your time so far, spread the same way, gives the time at the finish. It says nothing in the first twentieth of the course, and a medal has to stay in reach for half a second, or the word would flicker. Run the tool again when a route has changed.
- **Course bar.** One mark for each gate at its true place, a diamond for you, a hollow one for the ghost. It looks like the bar that races already had for the whole field.
- **Crosshair.** The red arc fills when the left hook has something to hold on to, the blue one for the right.
- **Settings, HUD** has the size, the crosshair (arcs, cross, dot), the unit of speed, and what to compare with (best run, next medal, off). A small picture shows the choice. These settings go along with the account.

## Course select

A wall of pictures. The one in focus is flown behind the menu and explained at the top: the medals with their times, the one to go for next, what is missing, the length and your place on the leaderboard. Arrow keys, the mouse, a finger and a controller all move over it. The game waits until you rest on a course for almost half a second before it loads it, so a quick look over the wall loads nothing.

## Results

`review(level, splits, before, falls)` in `src/game/pace.js` compares a finished run part by part with the best run before it, or with the pace of the next medal on a first finish. `src/ui/results.js` draws one bar for each part: up is time won, down is time lost, and a diamond marks a fall. The sentence below names the part that matters most. Point at a bar, or touch it, and it says the same about that one. An Endless run has no chart.

Everything with a rule in it is in `results-logic.js` and tested without a browser.

## Controller

| | Flying | In the menus |
| --- | --- | --- |
| LT, RT | Left hook, right hook | No and yes to a friend's invitation |
| Left stick | Steer | Move |
| Right stick | Look | |
| A | Burst | Choose |
| B | | Back |
| X | Use item | Retry, on the results |
| Y | Back to the last gate | Leaderboard |
| LB, RB | RB is Burst as well | Turn the courier, change the tab |
| D-pad | Emotes, in a race | Move |
| View | Restart | Friends |
| Menu | Pause | |

- `src/game/pad.js` turns buttons into the keys that the menus already know, so every screen works with a controller without knowing about it. In flight it feeds the same input as the mouse and the keys.
- The page follows the last device used. Key names turn into buttons, of an Xbox or a PlayStation controller by its name.
- Aim assist is the one from touch: it turns the view a little toward the next lantern while the stick rests. It moves the camera only, and can be turned off.
- Unplugging it pauses a solo run. A controller that the browser does not know (`mapping` is not `standard`) gets a notice in Settings instead of wrong buttons.
- Typing in the chat needs a keyboard.

## Keys

Two places for each action, in **Settings, Keys**, for keys and mouse buttons. A key that is taken moves over, and an action that would be left with none gets a free one, so nobody can lock themselves out. Esc, T and 1 to 6 are fixed. `src/game/binds.js` holds the rules, and the help texts and hints read from it.
