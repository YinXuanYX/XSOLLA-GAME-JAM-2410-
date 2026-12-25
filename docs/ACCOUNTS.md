# Accounts

Goal: sign in once and find your settings, name, look and best runs on every device. Signed-in players share a leaderboard for each map, can fly [Ranked](RANKED.md), earn Lumens for the [shop](SHOP.md) and have [friends](FRIENDS.md).

Playing never needs an account. Only a rating, a purse and a friend do, because they have to belong to somebody. A guest keeps everything in the browser, as before.

## Who owns what

| Fact | Owner on the page | Kept in |
| --- | --- | --- |
| Name, colour, look, flying lessons | `Profile`, `src/game/profile.js` | `soar.racer` |
| Settings, best runs | `Save`, `src/game/save.js` | `soar.v5` |
| Lumens, what was bought, the banner that hangs | `Wallet`, `src/game/wallet.js` | `soar.purse` |
| Friends, where they are, invitations | `Friends`, `src/game/friends.js` | nowhere |
| How things stand with the server, and who is still being signed out | `Account`, `src/game/account.js` | `soar.account` |

`Account` copies between the first two and the server. Nothing else on the page talks to `/api/`: `account.request(method, path, body)` does it for the friends.

Ratings, level and banners are only on the server, because the races change them. The page reads them with `account.ranked()` and `account.ladder(mode)`, and `account.wear(banner)` hangs a banner. The purse is a copy of what the server has, so that the page also knows what belongs to them without a connection. It is only ever written with what the server said.

The keys of `Profile` and `Save` also say whose they are. `owner` is the player's id, or missing for a guest. `heard` is the server's copy as the page last knew it, and what differs from it is what the server has not heard yet. `away` holds what other players left in this browser. All of it is written in one go, so a page that closes halfway cannot mix two players up. `src/game/owned.js` does this for both.

On the server, `server/accounts.js` answers `/api/`, `server/store.js` keeps the SQLite file, `server/google.js` talks to Google, `server/referee.js` checks flights and `server/Social.js` tells friends of each other. They run inside the race server.

## Signing in

Google only. There are no passwords, so there are none to leak or reset. The server asks for the `openid` scope alone, so it learns one number for each account and never sees an email address or a real name.

1. The page opens `/api/auth/google?to=<place>`.
2. The server sends the browser to Google with a `state`, a `nonce` and a PKCE challenge. What it needs to check the answer goes into a cookie that lives for ten minutes.
3. Google sends the browser back to `/api/auth/google/callback`. The server compares `state`, trades the code for an ID token over HTTPS, and checks `iss`, `aud`, `exp` and `nonce`.
4. The player gets a session: 32 random bytes in a cookie. The database only has their SHA-256. A session this browser still had is ended.

`to` says where the player was: `popup`, or a place like `profile` or `board-3`. Anything else counts as `profile`. Somebody who was in a custom lobby comes back with `lobby`, and somebody from the gate of Ranked with `ranked`. The code of the lobby or of the party waits in the `sessionStorage` of the tab meanwhile.

| `to` | After signing in | When it did not work |
| --- | --- | --- |
| `popup` | `/signed-in.html` | `/signed-in.html?no` |
| a place | `/?open=<place>` | `/?open=<place>&signin=no` |

The game does not hear from the small window itself, because Google's pages cut the link between the two. `/signed-in.html` says `signed-in` or `not-signed-in` on a BroadcastChannel named `soar`, and every open tab of the game asks who is here now. Tabs say `turned` there when they give the browser to somebody else.

The cookie is `__Host-soar`: `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`. On plain http, which is only the dev server, it is `soar` without `Secure`. A session lasts 180 days from the last visit.

The same cookie comes with a socket to the race server. `accounts.caller(req)` says whose it is, by the rule for every request that changes something: the `Origin` has to be this site, or the socket is a guest's. It does not make the session last longer. A socket can stay open long after somebody has signed out, so `still()` says whether the session counts right now.

## The API

Everything is JSON with `cache-control: no-store`. An error is a status and `{ "error": "<code>" }`. Anything but a GET needs `content-type: application/json` when it has a body, and an `Origin` header that is this site.

The page sends `soar-player: <id>` with everything but `GET /api/me`: the player it speaks for. Another tab may have let somebody else in since, and then the cookie is theirs. When the two differ the answer is 401 `guest` and nothing happens.

| Request | Body | Answer |
| --- | --- | --- |
| `GET /api/me` | | `{ signIn, player }` |
| `PUT /api/me` | any of `name`, `color`, `look`, `settings` | the same four as they are kept now |
| `DELETE /api/me` | | 204. Everything about the player is gone |
| `POST /api/runs` | `{ course, value, splits, ghost }` | `{ better, best, place, of, pay }` |
| `GET /api/board/<course>` | | `{ rows, me, of }` |
| `GET /api/ranked/me` | | `{ xp, banner, banners, solo, team, flights }` |
| `PUT /api/ranked/me` | `{ banner }` | `{ banner, banners }` |
| `GET /api/ranked/board/solo`, `/team` | | `{ rows, me, of }` |
| `GET /api/shop`, `POST /api/shop/buy`, `/equip` | | See [SHOP.md](SHOP.md#the-api) |
| `GET /api/friends` and everything below it | | See [FRIENDS.md](FRIENDS.md#the-api) |
| `POST /api/signout` | | 204 |

- `signIn` is false when the server has no Google keys or does not know its own address. `player` is null for a guest.
- `player` is `{ id, name, color, look, settings, purse, runs }`. `name`, `color`, `look` and `settings` are null until the page has sent them once. The server cleans all four, so the page takes over what comes back. A name with nothing left after that is `bad`. A part of the look that they have not bought is not kept either: it stays what it was.
- `purse` is `{ coins, owned, banner, daily, now }`, and `pay` what the run has brought. Both are described in [SHOP.md](SHOP.md#the-api).
- `runs` has one entry for each course slot (`slotOf` in `save.js`): `{ best, splits, ghost, place, of }`. In Endless `ghost` is null. Slots of routes that were redrawn since can be among them.
- `course` is a course id, `value` is seconds, or metres in Endless, and `ghost` is what `Recorder` made. Endless needs its ghost too, or nobody could check it. It can last for hours, so there the ghost is text (`packed` in `save.js`), and its `splits` are checked and not kept.
- `better` says whether this run replaced the one on file. `best`, `place` and `of` are about the run on file afterwards.
- `rows` are the first 100: `{ place, id, name, color, look, value, at }`, `at` in milliseconds. `me` is `{ place, value }` or null. `of` counts everyone on the board.
- The answers under `/api/ranked/` are described in [RANKED.md](RANKED.md#module-contract). `solo` and `team` are the two ratings, `flights` the last 20 ranked races, `banners` all that the player owns. Only those who have flown their placements are on a ranked leaderboard.

| Status | `error` | When |
| --- | --- | --- |
| 400 | `bad` | Not JSON, a field that is missing or of the wrong kind, or a banner the player does not own |
| 401 | `guest` | Not signed in. The leaderboard needs it too |
| 403 | `origin` | The request came from another site |
| 402, 409 | | Something about the shop or about friends did not work, and the word says what |
| 404, 405 | `nothing` | No such thing here |
| 413 | `big` | More than 256 KB |
| 422 | `flight` | The referee does not believe the run, or one this good was taken off the board by hand |
| 429 | `often` | Too many requests. `retry-after` has the seconds |
| 500 | `oops` | Our fault. The log has a line, the answer says nothing |

The two addresses under `/api/auth/` are opened by the browser itself, so they never answer with one of these. Whatever goes wrong there, too many tries included, leads to the last column of the table under Signing in.

## Merging

What is on the page meets what is on the server each time the page opens, right after signing in, and when the line comes back. The result is the same however often it runs.

- **A save belongs to one player.** Records made as a guest go to whoever signs in first. If the browser holds another player's records, they are put away and nothing of theirs is sent or shown until that player is back.
- **Best runs:** the better one stays on both sides. A run the server lacks is sent with its ghost. An old Endless record without one stays in the browser.
- **A refused run** stays in the browser and is not sent again for a week. After that the referee may have learned better.
- **Name, colour, look and settings:** the server's copy wins, unless this page changed them and could not say so yet. This goes for each setting by itself, so two devices can change different ones. What an account does not have yet it takes from the page, but only what somebody chose there: a default is no choice, and would overrule what was set up on another device.
- **Graphics stay on the device.** Quality, frame limit, FPS counter and what Auto found out about the graphics card are never sent, because a phone and a PC want different ones. `SHARED_SETTINGS` in `save.js` lists what is, and `cleanSettings` is the only way in, on both sides.
- **What was bought** is the server's alone. A guest who tries something on does not wear it, so there is nothing to merge.
- **Signing out** sends what is left, ends the session on the server, and gives the browser back to a new guest with a new name. Settings stay. Without a connection the page is a guest's at once, and the rest follows when the line is back. What the server does not have by then, like a refused run, is put away for that player and not shown to the next one.
- **A session that ended elsewhere** makes the page a guest's too, with everything of the player put away.
- **Deleting the account** leaves name, settings and records in this browser, as a guest's.

## The leaderboard

- One for each map, for flights flown alone. A race has items and rivals to pull on, so its times do not count here.
- Only signed-in players are on it, and only they can see it.
- Level times rank by who flew it first.
- A redrawn route gets a new slot and so starts with an empty board.
- Ranked has two of its own, one for each mode, by rating.

## On the screen

| Part | File |
| --- | --- |
| The Profile screen: name, wardrobe, best runs, account | `src/ui/Profile.js` |
| The Shop, see [SHOP.md](SHOP.md#on-the-page) | `src/ui/Shop.js` |
| The room beside both, and the banner that hangs in it | `src/ui/Showcase.js`, `src/ui/showcase.css` |
| The courier in the dressing room behind them | `src/game/wardrobe.js` |
| Friends and their cards, see [FRIENDS.md](FRIENDS.md#on-the-page) | `src/ui/Friends.js`, `src/ui/Knocks.js` |
| The leaderboard, a sheet like Settings | `src/ui/Board.js` |
| Every sentence about the account and a place | `src/ui/standing.js` |
| Styles of the profile and the leaderboard | `src/ui/account.css` |

- `ui.join({ profile, save, account, courses, friends })` hands the screens the owners from the table at the top. They listen, and draw only what changed.
- The wardrobe has six parts on **Your look** (skin, crest, scarf, vapour, banner and colour) and the boot trail controls on **Trail**. Each opens on what is worn. Things from the shop that are not theirs have a price on them and lead there.
- `onProfile(action, data)` tells the game about the dressing room: `enter`, `leave`, `turn` with pixels dragged, `face` with the part that is looked at, `show` with one that was changed, and `fly` with whether the Trail tab is open. From the shop also `try`, a look to see on the courier without wearing it, and `cheer`.
- The dressing room is the start platform of the map behind the menu. The flight waits meanwhile, with its own run, and goes on afterwards. The grass around the courier is cut short for as long as they stand there, see `PLAYER_UNIFORM`. The courier stands in the middle of `.showcase-room`, wherever the styles put that box, and is as big as it allows. `tests/wardrobe.test.mjs` checks for every map that nothing stands in the way of the camera.
- On the Trail tab the courier flies on the spot, a little to the side, and the air streams past. See [TRAILS.md](TRAILS.md).
- `ui.visit(place)` goes to a place by its name in the address: `profile`, `shop`, `friends` or `board-3`. `main.js` does that for `?open=` and then cleans the address. `ranked` and `lobby` are places of the race, so `race.rank()` and `race.resume()` go there.
- The leaderboard keeps the last answer for each map. News replaces it, a lost line does not.
- Names of other players are set as text, never as markup.

## Checking a flight

The page sends the flight's ghost: the position 12 times a second, in decimetres. The referee flies along it against the server's own copy of the course and refuses a run whose ghost

- does not have as many points as its time allows,
- does not begin at the start,
- moves faster than anything in the game can, apart from a fall, which goes back to the last gate, and the clash on Atlantis, whose wave throws a racer once,
- misses a gate, passes them out of order, or does not reach the line or the distance it claims,
- reaches a gate later than the gate times say.

Where the game itself is not exact the referee sides with the player: a time may be a tenth of a second better than the ghost shows, and in Endless the last 20 m are not checked. What it lets through by mistake can be taken off the board, see `server/README.md`.

The autopilot (`?auto=1`) flies well enough to pass, so the page marks its runs with `auto` and never sends them. They stay in the browser until a flown run replaces them, whatever its time. In a dev build they count like any other, because our browser checks fly with it.

This stops typed-in times and edited clocks. Someone who writes a program to draw a believable flight can still cheat, as in any game that runs on the player's own machine.

## What is stored

Google's number for the account, the name, colour and look, the settings, and for each map the best run with its gate times and ghost. Sessions are stored as hashes. No email address, no real name, no IP address.

For Ranked: a rating for each mode, the pilot level, the banners, and the ranked races of the last 180 days with place, time and what they did to the rating. A race holds the names of AI racers and never that of a player. Those are read from the accounts each time, so they follow a rename.

For the shop: the Lumens, what was bought and when, which medals have been paid, and what went in and out in the last 180 days.

For friends: the friend code, who is friends with whom and since when, requests that nobody has answered, for 180 days, and when somebody was last here. Where somebody is and who has invited whom is only in memory.

**Delete account** in the profile removes all of it at once. In the history of the others an empty place is left, and a race that nobody else with an account flew is gone too. The daily copies of the database forget it within a week.
