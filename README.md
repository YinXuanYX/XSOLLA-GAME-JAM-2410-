# SOAR

Sling yourself through the sky with two grappling hooks. Runs in the browser on Three.js. Every model and texture is generated in code. The sounds and music are real recordings, credited in [CREDITS.md](CREDITS.md).

## Play

```bash
npm install
npm run dev
```

Open http://localhost:3000 in a desktop browser with a mouse or a controller, or on a phone or tablet.

| Action | Mouse and keys | Controller |
| --- | --- | --- |
| Left hook, right hook | Hold left mouse button, hold right mouse button (or Q, E) | Hold LT, hold RT |
| Look | Mouse | Right stick |
| Steer in the air | W A S D | Left stick |
| Burst (spends a charge), leap from the ground | Space or middle mouse button | A or RB |
| Back to the last gate | F | Y |
| Restart | R | View |
| Pause | Esc | Menu |

Every key and mouse button can be changed under **Settings, Keys**. The game follows the last device you used, and shows the buttons of a PlayStation controller when it is one.

If a world that turns upside down makes you feel sick, turn on **Keep the view level** in Settings.

**Settings, HUD** changes the size of the readouts, the crosshair, the unit of speed and what the clock compares you with.

### On a phone or tablet

Hold the red button for the left hook and the blue button for the right hook. Drag anywhere to look, even with a thumb that already holds a hook. The stick steers and Burst launches you where you look. When your thumb rests, aim assist turns the view a little toward the next lantern.

Open **Customize layout** in Settings, or **Edit controls** in the pause menu, to move and resize every control. Settings also has touch sensitivity, aim assist, vibration and screen orientation. The game follows the last device you used, so a mouse click brings the desktop controls back.

On Android the game goes full screen when you start a course. iPhone browsers do not allow that, so add the page to your Home Screen to play without the browser bars.

## How it plays

- Big arrow signs show the way at every bend, built from what each place is made of. Look the wrong way and a small one appears over your head.
- Hooks reel you straight in. Let go and you keep all your speed.
- Red and blue lanterns mark the line. Any solid surface also works.
- One that is both red and blue takes either hook. Hold on and it whirls you round what it hangs on.
- Hooking a lantern with the matching colour is a Sync. Syncs, gates, motes and near misses build Flow. Flow earns Burst charges.
- Gates are checkpoints. Falling costs about a second, not the run.
- You race your own best run as a ghost. Under the clock stands how far you are ahead of it, or which medal you are on the way to.
- The bar at the top is the course with its gates. You see where you are, and where your ghost is.
- The results show where you won and lost time, gate by gate, and where you fell.

| Course | Place |
| --- | --- |
| First Light | Grass islands and marble ruins at dawn |
| Stormcrown | Two laps up one giant tower, then the drop. LED arrows show the way |
| Moonwake | Crystal cave, aurora and a sky whale |
| Stormchase | Every other map in one course that never ends, another one every time. A storm wall hunts you |

The eight race maps below can be flown alone too, with medals and a ghost.

## Race your friends

Press **Custom lobby** on the title screen. **Create** gives you a four-letter code and a link to share, **Join** takes a friend's code, and **Quick join** finds whoever is online. Up to eight people race at once and bots fill the empty seats, so it also works alone.

Everyone votes for the map and gets ready. The host starts it, or the clock when you came by **Quick join**. Then it is 3, 2, 1, go. Points add up over a cup of four races.

| In a race | |
| --- | --- |
| Hook a rival | Point at someone ahead and hook them. You reel in and sling past |
| Slipstream | Fly behind someone to fill Flow |
| Perfect start | Hook right on go |
| Relics | Fly through one for an item, use it with C. Gale, Bolt, Pulse or Ward |
| Emotes | 1 to 6 |
| Chat | T, in the lobby and on the results too, and in a Ranked party. Enter sends, Esc goes back. Point at a line to mute its writer |

| Race map | Place | Only here |
| --- | --- | --- |
| Neon Meridian | A megacity at night, above its own smog | Hook the maglev, chain the boost rings |
| Cinder Maw | A live volcano at dusk | Dive into the vents and fly in through its mouth. It fires you out through the top |
| Azure Teeth | Limestone towers in a clear bay | Skim the water for Flow, ride the blowholes |
| Nebula Reach | An asteroid belt, and the dreadnought in the middle of it | Everything falls slowly. Hook passing ships, fly through her hangar and let the breech fire you out |
| Vermilion Rush | A red rock canyon in late sun, below an old dam | Let go over the flood to ride through the low rings. Hook a lantern to vault back up |
| Atlantis | A submerged city, fighting pits and glowing caves | Hook glowing manta rays for speed. The leader triggers the trident clash. Hook back in after the shockwave. |
| Frosting Falls | A candy kingdom above clouds of candyfloss | King Crumble slaps twice. Watch his hand glow, then go over his palm and under the back of it |
| Hourfall | One day round a clock as tall as a mountain, twice as long as most maps | Whirl round planets, climb the tower, fly upside down through a hanging city, fall through an hourglass |
| Small Wonder | A house and its garden, and you are two centimetres tall. The longest map | Four marbles roll at the pace of the medals. Ride a lantern on a string, or one that a robin carries. Bounce on toadstools, swing round an oak, skip over the pond |

`npm run dev` includes the race server. To host it, see `server/README.md`. `docs/MULTIPLAYER.md` has the design.

## Friends

Sign in and press **Friends** at the top right, or F. Add people by their friend code or their name, up to thirty of them, or ask whoever flies next to you. You see who is online and where they are. **Invite** brings a friend into your lobby or your Ranked party, and **Join** takes you to theirs, one press each and no link. In a lobby or a party **Invite friends** and every free place open the same list, with the code and a link for whoever is not on it. An invitation comes as a card with **Join** and **Decline** (Y and N), and never in the way of somebody who is flying.

To try it on one computer, use two of the addresses under Ranked below. `docs/FRIENDS.md` has the design.

## Ranked

Press **Ranked** on the title screen. It needs an account, because a rating has to belong to somebody. One race is a match: six pilots of about your strength, one of eight maps drawn for you, and the same rules for everybody. Nobody gets better relics or a tailwind for being behind.

| | |
| --- | --- |
| **Solo** | Everyone for themselves. You climb by who you beat |
| **Team 3v3** | Solar against Lunar. Places are worth 10, 8, 6, 4, 2 and 1 point, and the side with more wins. Bring up to two friends with a code or a link, or search alone |
| Flying as a team | Your bolts and pulses pass your teammates by, and staying close to each other fills Flow for both |
| Ranks | Iron, Bronze, Silver, Gold, Platinum, Diamond, Stratos, Sovereign, each with a crest that grows with every division. Three races place you |
| Too few people | AI racers of your rating take the seats that are free after 12 seconds. Up to Platinum they are enough, after that you have to beat people |
| Leaving | Counts as last and a bit more. If only your line breaks you have a minute to come back |

Your banner hangs in the lobby with your look, your level and your rank. `docs/RANKED.md` has the design, the numbers and the reasons.

To try it on one computer, run `npm run dev` and open `http://ann.localhost:3000/api/auth/google?as=ann&to=ranked`. For a second pilot in the same browser use `http://ben.localhost:3000/api/auth/google?as=ben&to=ranked`, because each of these addresses keeps its own account. `RANKED_FILL=3 npm run dev` brings the AI racers after three seconds.

## Your profile and the leaderboards

Press **Profile** on the title screen for your name, your look, your trail and your best runs. The courier on the stage wears what you pick, and takes off to show you the trail. Drag to turn them, or press Q and E.

<img src="public/skins/courier.webp" width="84" alt="Courier"> <img src="public/skins/shogun.webp" width="84" alt="Shogun"> <img src="public/skins/orbit.webp" width="84" alt="Orbit"> <img src="public/skins/vanguard.webp" width="84" alt="Vanguard"> <img src="public/skins/molten.webp" width="84" alt="Molten"> <img src="public/skins/astral.webp" width="84" alt="Astral"> <img src="public/skins/drake.webp" width="84" alt="Drake"> <img src="public/skins/kitsune.webp" width="84" alt="Kitsune"> <img src="public/skins/clockwork.webp" width="84" alt="Clockwork"> <img src="public/skins/patches.webp" width="84" alt="Patches">

There are ten outfits, each with its own body, materials and moving parts, in 41 skins. The nine new outfits have three paints each, all free. The Courier has eight free paints and six in the shop. Any of them goes with any crest, scarf and trail, and in a race everybody wears their own colour on top. `docs/SKINS.md` says how they are made.

There are nine trails in ten sets of colours and three lengths, and everybody you race sees yours. `docs/TRAILS.md` says how they work.

**Sign in with Google** and all of it is there on every device, and your best runs go on the leaderboard of each map. Playing never needs an account, only Ranked, friends and the purse do. L opens the leaderboard from the course select and from the results, and so does a row of **Best runs**. `docs/ACCOUNTS.md` has the design.

## The shop

Press **Shop** on the title screen. Flying brings **Lumens**: for medals, new bests, ranked and custom races, and more for the first flight of a day. For now nobody runs out of them, so everything in the shop can be had. They buy skins, helmet crests, scarves, trails and banners, and nothing that makes anybody faster. No real money is involved.

The courier tries on whatever you look at, also without an account. Four things are cheaper every day, and what goes together is cheaper as a set. What is yours can be put on here or in the profile. `docs/SHOP.md` has the prices and the reasons.

## How it is built

`docs/REWORK.md` has the design and the module contract.

| Folder | Holds |
| --- | --- |
| `src/core` | Flight, collision, fixed clock, noise |
| `src/world` | Courses, level building, geometry, scenery, set pieces |
| `src/render` | Atmosphere, volumetric clouds, post-processing, surface shaders |
| `src/game` | Rules of a run, bot, camera, effects, saves |
| `src/actors`, `src/audio`, `src/ui` | Hero, sound, interface |
| `src/net`, `src/race`, `server` | Wire format, race rules and rivals, race server and bots |

Physics runs at a fixed 120 steps per second, so a 60 Hz and a 165 Hz screen fly the same arcs.

## Editing a sound

`tools/audio-recipe.mjs` says which recording each sound and song is cut from. After changing it, run `npm run audio`, or `npm run audio hit reel` for only those two. It needs ffmpeg. `dev/audio.html` plays every sound and measures its loudness.

Music is by Scott Buckley under CC BY 4.0. Keep the credit in Settings and in `CREDITS.md`. Everything else is CC0.

## Editing a course

Courses are data in `src/world/courses.js`. After changing one, run:

```bash
npm run bake     # a bot flies the empty course, then the level is built around that line
npm run signs    # stands the arrow signs beside that line, in clear view
npm run pilot    # four skill levels fly every course and report falls, missed gates and times
node tools/pace.mjs    # how the time spreads over each course, for the medal under the clock
npm test
```

`npm run bake` rewrites `src/world/baked.json`, which places gates, motes and medal times.

## Checking the start and the controller

The first checks what a player can do before the world is there. The second plays the whole game with a pretend controller, and changes keys. `docs/SCREENS.md` has the design of both.

```bash
NO_HMR=1 npx vite --port 3198 --strictPort
node tools/start.mjs --url http://localhost:3198/
node dev/pad.check.mjs
```

## Checking the touch controls

This opens the game on emulated phones and tablets, taps every control and flies a course with two thumbs. `docs/MOBILE.md` has the design.

```bash
npx vite --port 3105 --strictPort
node tools/touch.mjs
```

## Checking solo runs

This picks each map from the menu with the keyboard, flies it, and checks the clock, the medal, the ghost and the way back.

```bash
node tools/solo.mjs --port 3105    # the eight race maps, or name the ids
```

This measures how long the cover stays up when the map changes, and whether the page stands still behind it, on a computer four times slower. It needs a build to be served.

```bash
npx vite build && npx vite preview --port 3105
node tools/switch.mjs 7 9 --cpu 4
```

## Checking the profile and the leaderboards

This plays the profile, the shop, the friends and the leaderboards with keys, clicks and touch on ten screen sizes, against a pretend account. `dev/ui.html` shows each screen in each state, the options are at the top of `dev/ui.js`, `dev/accounts.js` and `dev/friends.js`.

```bash
NO_HMR=1 npx vite --port 3133 --strictPort
node dev/account.check.mjs
node dev/account.check.mjs real    # signs in and flies in the game itself, needs a graphics card
```

This opens the game itself for people who do not know each other: they sign in, become friends, invite each other, chat in a lobby, a party and a match, and go shopping. It needs a graphics card. `RANKED_FILL=3` saves waiting for AI racers.

```bash
RANKED_FILL=3 NO_HMR=1 npx vite --port 3140 --strictPort
node dev/people.check.mjs          # or some of: lobby party match verdict friends invite flight seats drawer shop
```

## Checking the races

```bash
npx vite --port 3105 --strictPort
node tools/race.mjs --people 3             # real browsers fly a whole race, chat, and must agree on every line and the result
node tools/race.mjs --people 3 --trouble   # the same with a dropped connection, a latecomer and a quitter
node tools/load.mjs                        # six full rooms against the server
```
