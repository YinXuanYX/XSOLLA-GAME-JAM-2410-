# Ranked

Goal: races that count. You press one button, fly against people of your strength within seconds, and see at once what it did to your rating. It works when nobody else is online, and nobody gets to the top without beating people.

Playing never needed an account and still does not. Only Ranked does, because a rating has to belong to somebody.

## What a player does

1. **Ranked** on the title screen, or key 2. Without an account a gate says why one is needed and signs them in on the spot.
2. The lobby: their banner hangs in the middle, with their level, look, rank and rating. **Solo** or **Team 3v3** at the top.
3. For a team race, a `+` beside their banner opens the list of [friends](FRIENDS.md), and one press asks them in. A link or the code brings anybody else. Up to three fly together. Everybody presses **Ready**.
4. **Find match**. The search widens as it goes, and after 12 s AI racers take the free seats.
5. **Match found**: both sides and the map, for a few seconds. Then the map loads, 3, 2, 1, go.
6. One race. The verdict shows the places, the score, the rating moving, and the Lumens it has brought. **Queue again**, or back to the lobby.

## Two modes

| | Solo | Team 3v3 |
| --- | --- | --- |
| Who | Six racers, each alone | Solar against Lunar, three each |
| Party | One | One to three. Free seats go to others, then to AI racers |
| Won by | Coming first | More points as a side |
| Rating | One of its own | One of its own |

One race is a match. A cup of four would be fairer by a little and much worse for everybody when somebody leaves in the second race, and the rating would only move every ten minutes.

### Points in a team race

10, 8, 6, 4, 2, 1. Two points a place, ten for the win, one for getting home. They add up to 31, an odd number, so with six racers home there is always a winner, and it is always the side that flew the better places. (10, 7, 5, 3, 2, 1 adds up to 28 and ties when 1st, 4th and 6th meet 2nd, 3rd and 5th.) Whoever does not get home scores nothing. If that leaves the sides level, the side with the racer furthest in front wins.

There is no bonus on top. A clean sweep is already 24 to 7, and a score that can be worked out in the air is worth more than one that has to be explained.

### Teams

| Rule | How |
| --- | --- |
| Colours | Everybody on a side wears its colour: amber for Solar, ice for Lunar, each with a sun or a moon beside it. Not red and blue, because those mark the lanterns |
| No friendly fire | A bolt goes past your teammates to the next opponent. A pulse leaves them alone |
| Formation | Within 50 m of a teammate, and faster than 40 m/s, you both fill Flow, whoever is in front. A teammate's wake fills it half as fast again as an opponent's |
| Hooking a teammate | Slings you past them like any rival, and costs them nothing |
| The grid | The sides alternate, so neither has the better lanes |
| After your own finish | You watch a teammate first |

## What is different from a custom lobby

The server sets the rules and nobody can change them.

| | Custom lobby | Ranked |
| --- | --- | --- |
| Relics | Better the further back you are | The same for everybody: the first one you take holds what the first one of every other racer holds, and so on. Whoever leads gets a ward for a bolt |
| Tailwind, extra Flow, full Burst before the line | For those behind | Off |
| Aim assist on touch | Up to 100% | Up to 50%, the default |
| Bots | Wait for people and hurry after them | Fly their own race, as fast as their rating says |
| Map | Voted for | Drawn by the server: the one the six have not flown for longest |
| Loading | Up to 15 s, then it starts | Up to 25 s, because a slow computer should not cost anybody a rank |
| Host | Sets bots, power-ups and assist | There is none |

The maps are the eight that were built for racing and take about the same time. Hourfall takes twice as long, and the three solo courses are over in half a minute.

A vote was left out on purpose. It costs time before every race, and it lets a player climb on one map.

## Ranks

A rating is a number, and a rank is a name for a stretch of it. Each division is 75 points, which is about three good races.

| Tier | From | | Tier | From |
| --- | --- | --- | --- | --- |
| Iron I, II, III | 0, 700, 775 | | Platinum | 1525, 1600, 1675 |
| Bronze | 850, 925, 1000 | | Diamond | 1750, 1825, 1900 |
| Silver | 1075, 1150, 1225 | | Stratos | 1975, 2050, 2125 |
| Gold | 1300, 1375, 1450 | | Sovereign | 2200 |

- Everybody starts at 1000. The first three races of a mode are **placements**: they move the rating more than three times as much, and the rank shows after the third.
- **The shield.** The first race that ends below your rank does not take it. The next one that costs you points does, so no race can gain points and lose a rank. Getting back over the line restores the shield. The rating itself is never bent, so nobody gains a point by it.
- Leaving a race goes through the shield.

### Crests

Each tier has a crest of its own, cut like a stone, and it gets grander on the way up: a plate of iron, a bronze shield, a silver one with wings, gold with spurs, a star of teal, an amethyst between blades, the wings of Stratos, and a sun for Sovereign. So the shape alone tells them apart, also where they are as small as a line of type.

- **Divisions** add blades to the wings and light to the facets, and one, two or three crystals at the foot.
- **Without a rank** there is an empty frame with a shard for each placement race. Those that have been flown are lit.
- `crest(rank, { placed })` in `src/ui/ranked-art.js` draws one in full, with the glow around the higher tiers. `crestIcon` gives the same as a picture for lists, where a hundred rows would be thousands of shapes. Colours that run have names of their own in each crest, because many of them share a page.
- After a rise the blades open one by one, the stone is struck and the crystals fall into place. `.rise` in `ranked.css` moves the parts `crest-feather`, `crest-disc`, `crest-pip`, `crest-rays` and `crest-aura`.

## The rating

### Solo

You have flown a duel against each of the other five. With `E = 1 / (1 + 10^((theirs - yours) / 400))`:

`change = K x mean over the five of (1 if you came in before them, else 0, minus E)`

Between six equal pilots that is +24, +14, +5, -5, -14, -24. Whoever does not get home comes after everybody who does, in the order of how far they got.

### Team

`change = K x (won - E of the sides) + 12 x mean over the three opponents of (beat them - E)`

- A side is as strong as its average, plus 20 for a duo and 40 for a trio, because people who know each other fly better together.
- Nobody counts as more than 400 below the best of their own party, here and in the queue. Two strong pilots who bring a weak account would otherwise meet weak opponents, and climb to the top on them.
- The second part is at most 6 or so. First place in a lost race turns -24 into -18, last place in a won one turns +24 into +18. The winners never lose points and the losers never win any: where the second part would turn a win into a loss it shrinks, and for all six alike, so that the sums still add up.
- It only counts opponents. Passing your own teammate changes nothing, so there is no reason to.

### K, how much one race moves

| Placements | Up to 10 races | After that | From Diamond |
| --- | --- | --- | --- |
| 160 | 72 | 48 | 32 |

Among people with the same K, what some gain is exactly what the others lose, to the point.

### AI racers

- They fill what is free, so there is always a match. Every screen marks them as **AI**.
- Their rating is what they are worth: it was measured in 121 races of bots against each other by the rules of Ranked, see `server/bots.js`. A 1000 flies about as fast as a silver medal asks, a 1750 as fast as gold, a 2400 as fast as the author.
- Alone, each of the people has some around their own rating, however far apart they are. In a team race they make both sides as strong as each other. Their ratings are between 400 and 2600. They never wait for anybody and never hurry after anybody.
- Beating one counts in full up to 1300, where Gold begins. From there on it counts less and less, half of it at 1525, and nothing from Diamond on. Losing to one always costs at least half. Somebody who only ever flies against them, and wins every time, stays in Platinum.

### Leaving

- Whose line breaks has a minute to come back, in the same tab or a new one, as long as the race is still on. The others wait for them until the last call is over. The seat belongs to the account.
- Leaving, or not being there at the end without having finished, is last place, 12 points on top, no Lumens, and no way through the shield. It counts from the moment the match is found, so nobody dodges a map or an opponent.
- The next search has to wait: one minute, then three, then ten. After six hours without leaving a race it begins anew.
- In a team, those who were left behind lose only half. Not if they came in the same party, or a friend could take the fall.

## The queue

- One account has one seat. Opening Ranked in a second tab takes the seat over, also in the middle of a race, and the first tab says so.
- A party looks for others within 150 points, after 5 s within 350, after 9 s everywhere. Whoever has waited longest decides how wide.
- Sides are made so that parties stay together, people are spread evenly, and the averages are as close as they can be. AI racers even out the rest.
- Everybody in a party has to be ready, and anybody can call the search off.
- A line that breaks does not end a search. It waits eight seconds for them, and goes on from where it was.

## Parties

- Everybody in the lobby has a party, at first alone, with a four-letter code and a link.
- **Open**: whoever has the code walks in, and friends see that they can. **Closed**: only friends whom the leader has invited, and the free places beside the banner tell the others so.
- The one who has been there longest leads: they pick the mode, open and close the door, and can take somebody out.
- Solo is flown alone, so a party of two or three cannot switch to it.
- A party stays together through a race. Whoever joins meanwhile waits for the others.

## Pilot level

The number at the top of a banner. Every race flown to the end earns points towards it, whatever it did to the rating: 60, 10 more for each racer behind you, 30 for a win, or 25 when you did not get home. Level 2 takes 200, and each level 50 more than the last.

It also brings Lumens, 20 to 90 by the place, for the [shop](SHOP.md#what-flying-pays).

## Banners

`src/net/banners.js` lists them and `src/ui/banners.js` draws them, with the skies and what flies in them in `src/ui/banner-art.js`. Everybody owns the first one, **First Flight**, and it is not stored that they do, so it holds for every player there ever was. The other eight come from the [shop](SHOP.md). The table `banners` has what somebody got besides, and `players.banner` the one they hang, which they pick in the shop or in the profile. How rare a banner is shows in its frame.

## On the wire

Everything here goes over the same socket as the other races, and `docs/MULTIPLAYER.md` holds for all of it that is not mentioned.

The server knows who somebody is from the session cookie that comes with the socket, never from what the page says. It believes the cookie only when the page is one of this site. It asks again whether the session still counts before every search.

### Game to server

| `type` | Fields |
| --- | --- |
| `ranked` | `mode`: `solo`, `team` or null for as it was. `code`: a party to join, or empty. Enters Ranked, or reads the player's banner and rating again. Answered with `party` or `error` |
| `mode` | `mode`. The leader's |
| `door` | `on`: open. The leader's |
| `kick` | `id`. The leader's |
| `ready` | `on`. In the lobby. Once everybody is, the search begins, and it ends when somebody takes it back |
| `leave` | In a match: leaves it. In a party with others: leaves them |
| `chat`, `emote`, `profile` | As in a room. Without a match they go to the party. Every line carries the code of the place it was said in, so none gets from a party into a match |
| `invite`, `befriend` | See [FRIENDS.md](FRIENDS.md#on-the-socket-of-a-race) |

Closing the socket with 1000 leaves everything.

### Server to game

```js
party = {
  type: 'party', code: 'KITE', mode: 'team', open: true, leader: 2,
  members: [{
    id: 2, name: 'Juno', color: 1, look, banner: 'first-flight', xp: 1240, solo: Rating, team: Rating,   // look: all of it, `duo` too
    ready: false, online: true, racing: false,   // racing: in a match right now
    rest: null,                                  // server time until which they may not search, after leaving a race
  }],
  queue: null | { since: 1766400000000, reach: 150 | 350 | null, found: 2, fillsAt: 1766400012000 }, // reach null: everywhere. found: people so far, of 6
  maps: [5, 6, 7, 8, 9, 10, 11, 13],
}
Rating = { elo, peak, rank, held, games, wins, podiums, streak, placed }   // see src/net/ranked.js. rank null: not placed yet
```

A match is a `room` as in `docs/MULTIPLAYER.md`, with `open: false`, `host: null`, a code nobody can type, no votes, and

```js
room.phase     // 'found' | 'load' | 'grid' | 'race' | 'results'
room.map       // known from the start
room.players   // each with `team`: 0 Solar, 1 Lunar, or null in solo
room.results   // `gained` is the team points, 0 in solo
room.ranked = {
  mode: 'solo' | 'team',
  racers: [{ id, name, color, look, team, ai, party, banner, xp, elo, rank }],  // all six from beginning to end, also who left.
                                                                            // xp null for AI. party: the same number for people who came together
  score: [18, 13] | null, winner: 0 | 1 | null,                             // in `results` of a team race
  verdict: null | { [id]: { delta, before: Rating, after: Rating, xp: { before, after }, left } },   // in `results`, for people. {} when it could not be saved
}
```

| `type` | |
| --- | --- |
| `gone` | Also `over`: the match has been put away, and `void`: it could not be flown and nothing was counted. Whenever a match is gone the party is still there and follows. `idle`: 15 minutes in the lobby without doing anything, and out of Ranked |
| `error` | Also `account-required` (they are out of Ranked), `ranked-off` (this server has no accounts), `no-party`, `party-closed`, `party-full`, `party-busy` (solo with company), `racing` (not during a race), `cooldown`, `kicked` |

## Module contract

### `src/net/ranked.js` and `src/net/banners.js`

Pure, shared by server and game. Read them, they are short.

### `server/store.js`

```js
store.card(id)          // { id, name, color, look, banner, xp, solo: Rating, team: Rating }, or null when there is no such player any more
store.flown(id, n = 3)  // the maps of their last ranked races, the newest first
store.settle(match)     // files a match, all of it or nothing. -> Map of player id -> { before: Rating, after: Rating, xp: { before, after }, pay }
// match = { mode, map, score: [18, 13] | null, racers: [{ player, name, team, place, time, elo, delta, won, podium, good, left, xp, coins }] }
// racers from first to last. player: account id, null for AI. name: kept for AI only. time: seconds or null. elo: before the race.
// delta, won, podium, good and left go to `advance`, xp and coins are what the race earned. The rating is read again inside
// the transaction. Somebody whose account is gone by now is left out and does not stop the others.
store.ladder(mode, id)  // { rows: [{ place, id, name, color, look, banner, xp, elo, rank, games, wins, podiums }], me: { place, elo, rank } | null, of }
                        // the first hundred who are placed, by rating, then by who had it first
store.flights(id, n = 20) // [{ mode, map, at, score, place, time, team, elo, delta, left, field: [{ place, name, team, ai, mine }] }], the newest first
store.banners(id)       // every banner they own, the default one included
store.grant(id, banner) // for the shop. Whether it is new to them
store.wear(id, banner)  // Whether they own it. Only then it is hung
```

Names in a race that is over are read from the players, never copied, so a deleted account is out of everybody's history too. A match that no player is left in goes with its last one.

### `server/accounts.js`

| Request | Body | Answer |
| --- | --- | --- |
| `GET /api/ranked/me` | | `{ xp, banner, banners, solo, team, flights }` |
| `PUT /api/ranked/me` | `{ banner }` | `{ banner, banners }`. 400 `bad` for one they do not own |
| `GET /api/ranked/board/solo`, `/team` | | `{ rows, me, of }` |

```js
accounts.caller(req)    // { id, still() } or null: whose session came with a socket that a page of this site opened.
                        // still() asks whether that session counts right now
attachRace(server, { accounts, ... })   // Accounts, or null for a server without them
```

### `src/game/account.js`

```js
account.ladder(mode)    // { rows, me, of }, or null when signed out or cut off
account.ranked()        // the answer of GET /api/ranked/me, or null
account.wear(banner)    // whether the server took it
```

### `server/Ranked.js`, `server/Match.js`

`Ranked` has the parties and the queue. `Match` is a `Room` that begins with `found` and ends after `results`. `Hub` owns both kinds of room and says who sits where. `Race` takes `teams`, `fair` and `deck`.

### `src/ui/`

| Part | File |
| --- | --- |
| Crests, team marks | `ranked-art.js` |
| Banners | `banners.js`, `banner-art.js` |
| The gate and the lobby | `race/RankedLobby.js` |
| Match found | `race/Faceoff.js` |
| The verdict after a race | `race/Verdict.js` |
| Leaderboard, own races, and how it works, as sheets | `Ladder.js`, `Guide.js` |
| Styles | `ranked.css`, `ladder.css` |

`dev/ranked.html` shows every one of them with made-up people.
