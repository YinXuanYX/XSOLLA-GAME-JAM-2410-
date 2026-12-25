# Multiplayer races

Goal: up to eight people race the same map at the same time, in a browser, within a few seconds of asking for it. A race must stay fun when you are alone, when you are losing, and when someone's connection is bad.

## What a player does

1. **Custom lobby** on the title screen, or key 3. Type a name, pick a colour.
2. **Create** makes a private lobby with a four-letter code and a link. **Join** takes a code. **Quick join** goes to whoever is online. Opening a link goes straight into the lobby. [Friends](FRIENDS.md) need neither: **Invite friends**, or a click on a free seat, shows who is online, and one press each brings them in.
3. In the lobby everyone votes for a map. The most votes win. A tie is drawn by lot, and everyone watches the draw. One line says what the lobby waits for, and one button (R) helps it along: **Start race** for the host of a private lobby, **Ready up** for everybody else.
4. The map loads behind a title card, then 3, 2, 1, go.
5. Race. After the first racer is home the others have 30 seconds.
6. Results give points, and Lumens for the [shop](SHOP.md) to whoever is signed in. A cup is four races. Then the vote opens again.

Bots fill empty seats, so one person can always race. Everyone can chat in the lobby, during the race and on the results.

## The title screen

A bot flies a course behind the menu, and a line names that course. The number keys 1 to 5 press the entries.

| Key | Entry | |
| --- | --- | --- |
| 1 | Play | The courses, flown alone |
| 2 | Ranked | One race for a rank, alone or three against three. It needs an account. See [RANKED.md](RANKED.md) |
| 3 | Custom lobby | Everything in this document |
| 4 | Profile | Your look, your trail, your best runs and your account. See [ACCOUNTS.md](ACCOUNTS.md#on-the-screen) |
| 5 | Shop | Skins, crests, scarves, vapours and banners for the Lumens that flying brings. See [SHOP.md](SHOP.md) |

The top right corner has the purse, the friends (key F) and the settings.

Everything below is about custom lobbies. Ranked flies on the same rooms, clock, wire and screens, and [RANKED.md](RANKED.md) says what is different there.

## What makes it a race

| Feature | Rule |
| --- | --- |
| Rival hook | Point at a rival and hook them. You reel in, let go as you reach them, and sling past. Nothing happens to them. The same rival cannot be hooked again for 3 s |
| Slipstream | Flying in the trail of a rival fills Flow, and Flow pays for Burst |
| Perfect start | Hook within a fifth of a second of the signal |
| Relics | Three in a row across the line. One item at a time |
| Gale | Two seconds of wind at your back |
| Bolt | Cuts the hooks of the next racer ahead for 0.9 s |
| Pulse | Cuts the hooks of everyone within 75 m |
| Ward | Blocks one hit |
| Catch-up | The further back you are, the more Flow you earn and the better the relics |
| Live standings | Place, gaps in seconds, everyone on a course bar |
| Watching | Finished and late players follow the others |
| Emotes | Six of them, on keys 1 to 6 |
| Chat | Free text for everyone in the room, before, during and after the race. See [Chat](#chat) |

Flight constants stay frozen. Everything above works through Flow, wind, boosts and hook points that already existed.

## How it works

- Each player flies their own `Racer` locally, at the fixed 120 Hz step, so flying feels exactly like solo.
- The game sends its motion 20 times a second. The server sends everyone's back in one packet. Rivals are drawn where they are now, by running their last motion forward.
- The server owns the room, the clock, the map, relic contents, hits, bots and results. It never simulates a human.
- The server checks what it can cheaply check: gates in order, a possible speed, a finish that matches its own clock.
- `src/net/protocol.js` is the whole wire format. Both sides import it.

## Rooms

`lobby -> draw -> load -> grid -> race -> results -> lobby`. Times are in `PHASES`.

| Phase | Ends when |
| --- | --- |
| lobby | Open room: 20 s after the first person is in, 3 s once every person is ready, and never under 8 s after someone joins, ready or not. Private room: at once when the host starts it, with a timer of 20 s only between the races of a cup. The server would also start it 3 s after every person is ready, but the host has no ready button |
| draw | Time |
| load | Every person has sent `loaded`, or time. Right after the server starts it also waits for the server's own copy of the map |
| grid | `startAt` |
| race | Everyone is home, or `LAST_CALL_MS` after the first person or bot finishes, or 240 s. A finish made in time may arrive 0.4 s late |
| results | Time, or as soon as every person is ready |

- Someone who arrives after `lobby` watches until the next one.
- A dropped player keeps the seat for 20 s and comes back with their token. In the lobby of a private room it is 180 s, because sending the invite from a phone cuts the line. A racer who leaves mid-race is out.
- The host is the person who has been there longest. A room with no people closes.
- Whoever becomes host in the lobby of a private room is no longer ready, because their button now starts the race.
- Grid: random for the first race, then the points leader starts last. It is drawn when `load` begins, because the game builds the map around its own slot.
- A cup ends after `CUP_RACES`. Its last results phase has `cup.over: true` and then points and wins go back to zero.
- A host whose connection dropped is passed over until they are back. `bots` changed during a race counts from the next lobby.
- The host can switch off power-ups and aim assist for the whole room. Without power-ups there are no relics, for people and bots. With aim assist off the page ignores each player's own setting for touch, which the server cannot check. Both only change in the lobby and stay until the host changes them again.
- `quick` picks the fullest open room in `lobby` or `results`, or opens one. In an open room it does nothing.
- A name or colour that cannot be had is not an error. The room shows what you got: no two people share a colour, and an empty name keeps the old one.
- Someone who does nothing for 15 minutes is taken out with `gone: closed`.

### Seats

- Ids fit in one byte. People get 1 to 239 across the whole server, and each room numbers its bots from 240.
- People take eight seats at most. Bots fill a room to six racers, with at least three of them while there are seats, and step aside for people in the lobby. They never come or go during a race, so with late watchers `players` can be longer than eight.
- `players` is who is in the room now. A person who leaves is gone from it at once, while `grid` and `results` can still name them. Remember the names you have seen.
- Closing the socket with code 1000 is leaving. Any other way of losing it keeps the seat for a while.
- When a second tab takes the seat over, the first one gets `gone: replaced` and then a new `welcome`. It stays connected as somebody new.
- After `error: version`, and after `error: busy` in answer to `hello`, the server hangs up.

### Looks

- A look is `{ skin, crest, scarf, duo, trail, tint, reach }`, and `vapour` when it is not the plain one. `src/net/looks.js` has the ids and `cleanLook`, which turns anything into a good look. Unknown ids become the first of their list, so an old page and a new one can meet.
- The server cleans what `hello` and `profile` bring, takes out what the player has not bought, and passes all of it on but `duo`. That stays behind: it chooses between red and blue and the racer's own colour when flying alone, and in a race everyone wears their own colour.
- That colour goes on the accents and the scarf of every skin, and a little of it on the pale parts (`wash` in `src/actors/skins.js`).
- Someone who changes their look during a race is seen in it from the next race on, because bodies are dressed when a race loads.
- `trail`, `tint` and `reach` are the boot trail that a courier leaves in the air. [TRAILS.md](TRAILS.md) has the styles and what a race does with them.
- Bots get a random look when they sit down and keep it. They only wear what everybody has.

### Chat

- Everyone in the room reads every line, latecomers and people who watch too. Bots say nothing.
- A line is plain text of up to 120 characters. `cleanChat` in `protocol.js` drops control characters, invisible ones and piled up accents, on both sides. Emoji stay. The game only ever shows a line as text.
- A line carries the name and colour of its writer, because they may have left by the time someone reads it.
- At most five lines in 8 s for each person. The game holds the sixth back, says why and leaves it in the field. The server counts too, with 1.5 s of slack for lines that arrive bunched up, and answers `hush` with the text it refused. Its count belongs to the person, so leaving and rejoining does not reset it.
- The room keeps its last 40 lines and sends them, marked `old`, to whoever joins or comes back. `n` goes up by one with every line, so the game skips what it already has.
- Every message carries the `code` of its room or party, because each of them counts its lines from 1. A line that was on its way while the player went from one to the other is not taken for one from the new place. `Lines` in `race/logic.js` keeps the count and starts anew with each place.
- A party in Ranked has a chat of its own, by the same rules. It goes on after a match with what was said before it, and lines that came meanwhile are caught up on.
- Mute works on your own screen only. It hides what that person has said and will say, until you press Undo or leave the room.
- The limits are in `CHAT`. Nobody moderates what people write, and nothing is stored after the room closes.

### Votes, fairness and results

- Only people's votes count. People may vote for any map in `maps` or for `RANDOM_MAP` (`'random'`). Bots cheer for the people's favourite a few seconds later, including `RANDOM_MAP`, and take that back while people are level, so the card with the most votes is always the one that wins or is in the lot. When `RANDOM_MAP` wins outright it draws from every map except the last one. When it ties with real maps, each tied leader has an equal chance and `tied` holds the tied maps plus the fresh pool. Without votes it is any map but the last one.
- Gates count in order. After a dropped connection the next gate may skip ahead.
- A gate or finish that nobody could have flown, or that lies in the future, is ignored. A finish that arrives more than 2.5 s late is pulled to the latest time the server can believe, or keeps its time if it was sent within 5 s of coming back.
- Results: finishers by time, then those still flying by distance, then those who left. Without a finish `time` is null and `gained` is 0.
- `wins` counts races won in this cup and splits level points.
- A bolt or pulse passes over anyone who is home, out or disconnected.
- A racer who has sent no motion for 2 s is shown to the others as fallen (`FLAG.dead`) until they are back.
- Bots fly the same `Racer` with the same keys as a person. They ease off when they are ahead of the people and try harder when behind, by cruising slower or faster, and the easier ones may fumble a hook. They are never moved or given speed.

### Game to server

| `type` | Fields |
| --- | --- |
| `hello` | `v`, `token?`, `name`, `color`, `look`. Always first |
| `ping` | `t` (any number, sent back) |
| `quick`, `create`, `join` | `join` has `code` |
| `leave` | |
| `profile` | `name`, `color`, `look` |
| `vote` | `map` (a map id or `RANDOM_MAP`) or `null` |
| `ready` | `on` |
| `option` | `bots`, one of `BOT_LEVELS`. Host only |
| `allow` | `what`, one of `ALLOWS` (`items`, `assist`), and `on`. Host only, in the lobby |
| `start` | Host only, private rooms |
| `loaded` | `round` |
| `gate` | `index`, `t` seconds since `startAt` |
| `finish` | `t` seconds since `startAt` |
| `grab` | `index` of the relic |
| `use` | `kind` |
| `blocked` | `from`, `kind`: my ward ate it |
| `emote` | `index` |
| `chat` | `text`. In every phase |
| `invite` | `to`, the account of a friend. See [FRIENDS.md](FRIENDS.md#on-the-socket-of-a-race) |
| `befriend` | `id`, the seat of somebody to ask |
| binary | `packMotion(MOTION.up, [snapshot])` |

### Server to game

| `type` | Fields |
| --- | --- |
| `welcome` | `id`, `token`, `v`, `room?` (code, when a seat was kept) |
| `pong` | `t`, `now` |
| `room` | The whole room, on every change. See below |
| `gone` | `reason`: `left`, `closed`, `replaced` |
| `error` | `code`: `no-room`, `full`, `version`, `busy`, `often` (too many rooms entered in a row), and `text` to show |
| `item` | `kind` |
| `strike` | `from`, `to`, `kind`. Sent to everyone. The target applies it with `Racer.strike` |
| `used` | `id`, `kind`. For the effect on other screens |
| `blocked` | `id`, `from`, `kind` |
| `gate` | `id`, `index`, `t` |
| `finish` | `id`, `t`, `place` |
| `emote` | `id`, `index` |
| `chat` | `code`, `lines: [{ n, id, name, color, text }]`. One new line to everyone, or with `old: true` up to 40 of them to whoever joins or comes back |
| `hush` | `code`, `text`: your line, refused because it came too soon after the others |
| `earned` | `why`: `race` or `ranked`, `earned`, `parts`, `coins`: what the race has paid, to its owner alone, just before the results. Sent again to whoever comes back |
| `pilots`, `befriended`, `invite-sent`, `invite-no`, `invite-answer` | About friends, see [FRIENDS.md](FRIENDS.md#on-the-socket-of-a-race) |
| binary | `packMotion(MOTION.down, snapshots)`, everyone in the race, 20 times a second in `grid` and `race` |

```js
room = {
  type: 'room', code: 'KITE', open: true, host: 2, phase: 'lobby', round: 3, // round goes up when `draw` begins, 0 before the first
  endsAt: 1766400000000 | null,          // server time the phase ends, null when untimed
  cup: { race: 2, of: 4, over: false }, bots: 'mixed',
  allows: { items: true, assist: true },  // what the host has left on
  maps: [5, 6, 7, 8, 9, 10, 11, 1, 2, 3],              // playable map ids that can be voted for (clients also show RANDOM_MAP)
  players: [{ id, name, color, look, bot, ready, vote, points, wins, online, racing }], // vote: null, a map id, or RANDOM_MAP. racing: has a place in this race, set from `draw` on.
                                         // ready: in `load` it means the map is built. Bots are always ready
                                         // look: { skin, crest, scarf, trail, tint, reach, vapour? }, always known ids
  map: 5 | null, tied: [5, 6] | null,    // from `draw` on. Always real map ids. tied lists what the lot was drawn from
  startAt: 1766400000000 | null, grid: [4, 2, 7],  // startAt: from `grid` on. grid: ids in slot order, from `load` on, [] before
  results: [{ id, place, time: 61.2 | null, gained: 10 }],  // gained includes awards
  awards: [{ id, kind: 'hits' }],        // one point each, kinds in AWARDS  // [] until `results`
}
```

## Module contract

Units are metres and seconds, screen positions are CSS pixels. Modules never import `main.js`.

### `server/`

```js
// attach.js
export function attachRace(httpServer, { path = PATH, log } = {})  // -> { hub, close() }
// index.js: standalone. PORT=8787 HOST=127.0.0.1 node server/index.js. GET /race/health -> { ok, rooms, players }
// vite.js: a Vite plugin, so `npm run dev` and `npm run preview` include the race server
```

### `src/race/Racer.js`

A `Run` for races. `begin()` is the signal, `rivals` is a list its owner keeps up to date, `give(kind)`, `strike(kind, from)`, `input.item`. `fair` takes away what helps those behind, `team` makes rivals of the same `team` teammates. Extra events: `launch`, `tow`, `slingshot`, `draft`, `formation`, `relic { index }`, `item { kind }`, `use { kind }`, `struck { kind, from }`, `blocked { kind, from }`, and on a map with a giant `giant`, `windup`, `swing`, `slap`, `dodge`, `braced`.

### Couriers, `src/actors/`

```js
avatar.wear(look, color)   // look: from cleanLook. color: an index into COLORS, worn on accents and scarf by a look without `duo`. Puts on its trail too
avatar.setTeam(hex)        // one colour for a race, over any look. null goes back to what `wear` put on
bodyOf(look, cell)                // one mesh for all in that outfit and crest. cell: drops what is smaller, in metres
face({ look, color })             // src/ui/face.js: the helmet from the front as an SVG string without ids. look may be null
```

- `paint.js` lists the parts of a courier: shell, suit, trim, boots, metal, visor, core, left and right. Every vertex carries its part in `aPart`. A skin in `skins.js` dyes the parts and can change their finish, and the shader keeps the lighter and darker paint within a part apart.
- An outfit is a body of its own, and a skin is an outfit in one colour. [SKINS.md](SKINS.md) says how they are made. A worker sews the body of everybody in the lobby (`tailor.js`), so that a race does not wait for them.
- `crests.js` builds what goes on the helmet. A crest adds its own triangles behind those of the body and shades only what is near it, 20 to 50 ms.
- Scarf patterns are drawn in the cloth shader, `WEAVES` in `materials.js`, numbered as in `SCARVES`. On Low only your own scarf has them, not those of rivals.
- Colours, crests and patterns are uniforms and geometry, never new shaders, and the courier stays one draw. An outfit has a shader with the materials it is made of. On Low all rivals in one outfit share one mesh that has the crests of everyone who wears it.
- `AirTrails.js` draws the two lines behind the wrists. Its styles are numbered as in `VAPOURS` and share one shader. A rival has them only when they wear more than vapour, because a wake in their colour marks them already.
- `dev/avatar.html` shows any look in any pose and light, and contact sheets over all of them. The options are at the top of `dev/avatar.js`.

### `src/ui/RaceUI.js`, reached as `ui.race`

The UI only draws what it is given and reports what was pressed. `UI` handlers gain one function:

```js
onRace(action, data)
// 'open'                the title's Custom lobby was pressed. The game answers with ui.race.home(...)
// 'close'               back to the title from home
// 'quick' 'create' 'join' { code }   'leave'
// 'profile' { name, color }   'vote' { map }   'ready' { on }   'option' { bots }   'allow' { what, on }   'start'
// 'emote' { index }   'watch' { step }   step is -1 or 1, who to follow while watching
// 'chat' { text }       a cleaned line that is within the limit
// 'invite' { to }   'befriend' { id }   'visit' { kind, code }   'host' { to }   a friend is asked, a seat is asked to be friends, we go to a friend, we open a lobby for one
```

Every one of these is a press. The lobby's one button reports 'start' for the host of a private lobby and 'ready' for everybody else. 'vote' has a map id, `RANDOM_MAP` (`'random'`), or `null` when the player takes a vote back. 'leave' comes after a second press, and the game answers at once with `home(...)` or `close()`. On 'close' the UI is already back on the title.

```js
ui.race.home({ profile: { name, color }, link, error, code })
// link: 'connecting' | 'online' | 'offline'. error: text or null. code: prefilled from an invite link, or null
ui.race.room(room, { me, now, courses, invite })
// Called for every `room` message and in every phase. The UI picks its screen from room.phase:
//   lobby    players, map cards with live votes, chat, invite, bots, timer, and one button to start or get ready
//   draw     the vote result. A tie spins between room.tied and lands on room.map
//   load     title card of the map, who is ready
//   grid     HUD with the grid order
//   race     HUD
//   results  this race's order with points gained, then the cup table. cup.over crowns a champion
// me: my player id. now(): server time in ms. courses: id -> course data. invite: URL to share
ui.race.start({ course, players, me, length })   // clear the race HUD for a new race
ui.race.count(n)                                 // 3, 2, 1, then 0 for go
ui.race.frame(dt, live)                          // every drawn frame in grid and race
// live = {
//   place, standings: [{ id, s, gap, out, finished }],  gap: seconds behind the leader, null until known. In order
//   item: null | 'rolling' | kind, ward: 0..1, gale: 0..1, jam: 0..1, draft: 0..1,
//   tags: [{ id, x, y, distance, on }],  name plates over rivals. on: false hides it
//   incoming: null | { from, kind }, lastCall: seconds | null, watching: id | null, finished: bool,
// }
ui.race.callout({ title, line, tone })   // big centre text for 1.4 s. tone: 'good' | 'bad' | 'info'
ui.race.emote(id, index)                 // over that racer's plate in a race, beside their name in the lobby
ui.race.say(lines, old)                  // chat lines as the server sent them, repeats included. Returns true when somebody else said something new
ui.race.paid(pay)                        // what the race has brought in, for its results to tell. It comes just ahead of them
ui.race.here                             // where a friend could be brought to: { kind, code, count, max, mode, open, leads }, or null
ui.race.hush(text)                       // the server refused this line. It goes back into an empty field, with the reason
ui.race.link(state)                      // optional, in a room: 'online' | 'connecting' | 'offline'. Anything but online shows a notice outside the race
ui.race.close()                          // leaves every race screen
ui.flying(course)                        // names the course that the bot behind the title flies
ui.showPause({ race: true })             // Resume, Settings, Edit controls, Leave race. The race goes on behind it
```

- `home` may be called again for every change. It keeps the focus and a name that is being typed. With a `code` and no `error` it shows that the join is under way.
- `start` belongs to the current `room.round`. Until it is called for that round, `grid` and `race` keep the title card up, so a late arrival never sees an empty HUD.
- In `load`, `ready` on a player says that their map is built. In `results`, `points` already includes `gained`. The points fly over after 3.6 s and the cup table sorts itself.
- A row in `standings` may also have `left: true` (gone for good, `out` alone reads as down for a moment) and `state`: 'ward', 'gale' or 'jam', shown as an icon beside a rival.
- The draw moves 16 cards along `16 * (1 - (1 - t) ** 2.2)`, the curve `drawTick` follows.
- The results stay at the sides and leave the middle of the picture to the podium. Only the name of a cup champion sits at the top.
- `ui.race` handles its own keys on the capture phase and calls `preventDefault`: R for the lobby's button and for Continue on the results, T for the chat, 1 to 6 for emotes in a room and in a race, Enter for the chat in a race, left and right (or A and D) while `watching` is set. All other keys in a race stay with the game.
- The entry page opens with the focus on Create, or on Join when a code is filled in. Going back to the title puts the focus on Custom lobby.
- `lobbyNext` and `seating` in `race/logic.js` decide the button, the line beside it and the order of the list: people, bots, open seats. For 1.5 s after the button has changed between Start race and Ready up it ignores presses, so nobody starts a race by accident.
- `race/Chat.js` is one chat for the whole visit to a room, above all screens. `data-view` on `.chat` is `panel` for the whole chat or `feed` for the newest lines. The panel is always there on a wide screen. On a small one a button opens it, with the last line and the number of unread ones on it. In a race new lines stay for 9 s.
- While the field has the focus every key belongs to the text and none reaches the game. Only up and down lead out of it, outside a race. Enter sends. In a race sending, or Enter on an empty line, closes the chat, elsewhere it stays open. Esc leaves the field and keeps the draft, and only another Esc is about leaving the lobby.
- On a wide screen, someone who is writing keeps the field through `draw` and `load`. Entering the race (`grid` or `race`, and on the `GO` signal) closes the chat so flight keys work at once, and a covering chat sheet on a small screen also closes on `draw` or `load`. Any draft stays in the field.
- The chat also says who joined, who left and who the new host of a private lobby is. News about the same person replaces the line right before it.
- `ui.showGame(course)` still shows the normal HUD. The race HUD sits on top of it. `data-race` on `.soar-ui` is set from `start` to `close`.
- Map pictures are `maps/<id>.webp`, 640 by 360, in `public/maps`. A card without one still looks finished.
- Touch gets one more control, `item`, shown only in a race. `onPress('item')`. The key is C. Emotes are keys 1 to 6. On touch the Restart button becomes the emote button in a race and opens a tray, which also has the chat, so `onPress('restart')` never fires there. While watching, only Pause and emotes are left.
- `node dev/race.check.mjs` plays every screen in a browser. Name groups to run only those: `keys`, `chat`, `invite`, `touch`, `hud`, `ranked`, `tidy`, or one size such as `tidy:portrait`, so that several can run at once. `dev/race.html` shows each screen on its own, with a fake chat: `&chat=0..8` lines, `&talk` to open it.

### `src/audio/AudioEngine.js` additions

```js
count(n)            // 3, 2, 1 and 0 for go
launch()  tow()  slingshot()  relic()  item(kind)  useItem(kind, near)   // near 0..1: how close the user is
struck(kind)  blocked()  place(better)   // better: true gained a place, false lost one
lastCall()  drawTick(progress)  podium(place)
invited()  news()  bought(rarity)  paid(lumens)   // a friend calls, small news of friends, something is theirs (rarity 0..3), a flight has paid
windup(near)  swing(near, back)  slap()  dodge(strength)   // a giant's arm. near 0..1: how close you are, back: his backhand
pad(kind, note)  zip(side)  fling(side)   // what threw you, by the `kind` of the pad, and riding a string
// moods 'neon', 'ember', 'tide', 'cosmos', 'gorge', 'candy' and 'home', one for each new map
```

### Race maps, `src/world/maps/<slug>/`

| Map | Slug | id | Biome | Place |
| --- | --- | --- | --- | --- |
| Neon Meridian | `skyline` | 5 | `neon` | A megacity at night in the rain, above its own smog |
| Cinder Maw | `caldera` | 6 | `ember` | Across a lava lake at dusk, in through a volcano's mouth and out through its top. `docs/CINDER.md` has the design |
| Azure Teeth | `lagoon` | 7 | `tide` | Limestone karsts in a clear tropical bay, late morning |
| Nebula Reach | `cosmos` | 8 | `cosmos` | An asteroid belt off a ringed giant, and through a dreadnought a kilometre long |
| Vermilion Rush | `canyon` | 9 | `gorge` | Red mesas, a slot canyon and a dammed gorge in late sun. `docs/VERMILION.md` has the design |
| Atlantis | `atlantis` | 10 | `tide` | A submerged palace, fighting pits and glowing caves |
| Frosting Falls | `candy` | 11 | `candy` | Lollipops, a gingerbread village and a cake to climb, then the court of King Crumble and his castle, late morning |
| Small Wonder | `house` | 13 | `home` | A house and its garden at the end of an afternoon, seen from two centimetres up. `docs/SMALL-WONDER.md` has the design |

- `course.js` is the default export of a course, the same shape as in `src/world/courses.js`, plus `race: true`, `relics: [s, ...]`, `deathY`, `birds: 0..3`, `whale: false`, `mist: false`. It registers its own prefabs with `registerPrefab`. The server imports it in Node, so no DOM and no WebGL.
- Prefab extras: `coarse` (metres, builds a simple version for far away), `clearance` (metres the flown line keeps from it), `green`, `lethal`, `hookable`, `light` (one plain mesh, `{ kind, geometry }`, that stands in for all of a prefab's meshes on Low). Prop option `frame: true` centres something you fly through on the flown line.
- `look.js` is the default export `{ mood, palette, drift, surfaces, createDecor }`. `mood` and `palette` have the same keys as `MOODS` and `PALETTES`, plus `clouds: 0` to turn the cloud sea off and `fogBase` for the height fog gathers at. `surfaces` are recipes as in `src/render/surfaces.js` plus `light`, the GLSL colour used on Low, and optional `bright` and `textured`. `colors: true` gives the body the mesh's vertex colours as `vColor`. `sunlight` and `ambient` are GLSL for how much sun and sky reach a point, for a map that has worked that out beforehand.
- `createDecor(level)` returns `{ root, fx, setQuality(q), update(dt, time, run, camera, pipeline), dispose() }`. `root` draws in the opaque pass. An optional `paint` group holds the materials a map paints its own textures with. It is never drawn, but its shaders are readied while the map is covered. `fx` draws after it and may read `pipeline.linear.texture` (distance to the scene) and `pipeline.a.texture` (its colour). Both textures are missing on Low and Ultra Low (`q.light`).
- Every race map has a signature: something you can only do there, that changes how you race it. The rules live in `Racer`, a map only lists them in its course and draws them in its decor. They run on race time, so everyone sees the same thing at the same moment.
  - `rides: [{ from, to, r, u, speed, every, phase }]` something that travels along the course at `speed` from `from` to `to`, again every `every` seconds. Hook it and it slings you forward harder than a rival does. Draw it at `run.rides[i].position` while `run.rides[i].out` is false.
  - `pads: [{ s, r, u, radius, kick, lift, column, beat }]` a place that throws you: `kick` m/s along the course, or along `way: [x, y, z]` where the course bends off, `lift` m/s up. `column` makes it that many metres tall. `beat: { every, on, phase }` makes it fire only part of the time. `onBeat(beat, run.time)` from `src/race/Racer.js` says when. Positions are in `level.pads`. The racer emits `pad { index, pad }`.
  - A pad may also have `bounce`, the share of the speed you fall in with that it gives back, and `take`, the share of your speed it takes away first. The `pad` event carries `fall`, how fast you came down.
  - `fire: true` on a pad, a ride or `skim` sets a racer alight for a few seconds with a higher top speed. Each new fire reached in time makes it hotter. `run.burn` and `run.heat` are for drawing, and the racer emits `ignite { heat }`.
  - `wild: true` on one of the `currents` lets it carry people past the game's hard speed limit and holds them in its middle.
  - `walled: [from, to]` is a stretch with rock on every side. It needs no sign.
  - A ride may have a fixed height `y`, for what floats. A ride may have `floor`: below that height it lets go of you, so it never drags anyone into the water.
  - A beat may change once: `beat: { every, on, phase, then: { from: 32, every, on, phase } }`, for an eruption late in the race.
  - `turn: { at, title, line }` tells everyone at race time `at` that the race has changed, to go with a beat's `then`. With `s` in place of `at` it tells each racer as they pass that spot. The racer emits `turn`.
  - `waves: [{ from, to, speed, at, every, y, high, length, push, over }]` a front that rolls down the course from race time `at`. Whoever is on its face, up to `length` metres in front of it and lower than `high`, is carried along. The face holds up whoever sinks into it. `lead` puts the crest that people see so many metres ahead of the part that carries them, so its riders have it in view. With a `depth` the water stays that much higher behind the crest, and it throws back out whoever falls in, slower and out of rhythm (`run.water`, and the event `toss`). `run.waves[i]` has `s`, `out` and `on`. The racer emits `swell` when one is 150 m behind and `surf` when it has you.
  - `slaps: [{ from, to, warn, title, line, at(time), blow(time, position, out), sweep() }]` a giant who swings an arm across the way, on the race clock. `at` says which swing it is and how far along: `{ index, back, stage: 'wind' | 'swing' | 'rest', k }`. `blow` says whether the arm meets somebody at `position`: null, or `out` with the `velocity` it throws them with. `out.far` is by how many metres it missed. `from` and `to` bound the stretch he can reach, `warn` is how many metres before it people hear of him. `sweep` lists points of the arm over a whole cycle, so that no sign is put in its way.
    - One hit for each swing. It takes your speed and gives you the hand's, cuts the hooks for a moment, halves your Flow and ends the chain. A ward takes it instead and is spent.
    - The racer emits `giant { title, line }` the first time he is near, `windup` and `swing { near, back }`, and then `slap { back, way, position }`, `braced` when a ward took it, or `dodge { strength }` when it missed you by a little, which earns Flow. `run.slaps[i].hitAt` is the race time of the last hit.
    - `at` and `blow` are pure functions of race time, written by the map, and its decor poses the arm with the same ones. So what you see is what hits you, on every screen and for the bots on the server, and nothing about it is ever sent.
  - What only one map needs lives in its own `rules.js`, listed by biome in `src/world/maps/rules.js`, and not in `Racer`. A course stays plain data. All of it is optional:
    - `restart(racer)` and `step(racer, dt)` run with the race, on every fixed step, for people and bots and on the server.
    - `move(ride, time, level)` places a ride that does not follow the course. It returns false for the others.
    - `skips(lantern, pilot)` and `grips(lantern, pilot)` tell bots which lanterns to leave and which to hold on to.
  - A gate may have `r`, `u` and `radius`, and `also: [{ r, u, radius }]` for more rings at the same distance where the route parts. Any of them counts.
  - `gravity: 0.45` makes everything on the map fall at that share of the usual pull, for people, bots and the hop after a respawn alike. `Run` adds the difference to the wind it hands to `Flight`, so the flight model itself stays as it is. Left out, it is 1. Bots have no special case for it, so fly a light map with `npm run pilot` at every skill.
  - `skim: { y, high }` flying fast below `high` metres over `y` fills Flow and lifts top speed by 6 m/s. `run.skim` is 0..1 for spray and glow.
- `baked.json` comes from `node tools/pilot.mjs <id> --bake`.

## Hosting

Static files as before, plus one Node process behind nginx at `/race`. `server/README.md` has the setup, the nginx block, the limits and what it costs. The same address with `?social=<VERSION>` is the line for news of friends, which takes no seat.

- `npm run dev` and `npm run preview` carry the race server on their own port. `npm run race` runs it alone, and only there does `GET /race/health` answer.
- `attachRace` also takes `origins` (default `RACE_ORIGINS`), and `levels`, `now`, `phases` and `limits` for tests.
- The server flies its bots over its own copy of every map in `RACE_LIST`, built once when it starts, or in dev when the first room opens. A map that fails to build is left out of `maps`. Restart it after changing a course.
- `VERSION` must match on both sides, so deploy the server and the page together: `RACE_DIR=/opt/soar-race` makes `tools/deploy.sh` do both.
