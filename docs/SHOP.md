# Shop

Goal: something to fly for besides a time and a rank. You earn **Lumens** by flying and spend them on how you look. Nothing in it makes anybody faster, and nothing in it costs money.

**For now nobody runs out of Lumens.** `ENDLESS` in `src/net/shop.js` says so. The purse shows ∞, buying takes nothing and leaves no line in the books, and the answer `short` never comes. Prices and pays below stay in force: the server still counts what flying brings, so with `false` everybody has their real balance again, and keeps what they took.

## What a player does

1. **Shop** on the title screen, or key 5. Everybody can look around and try on whatever they like. Buying needs an account, because the Lumens have to belong to somebody.
2. The shelves have today's offers, the sets, and then banners, skins, crests, scarves and vapours. Beside them the courier wears whatever is looked at, and turns when dragged or with Q and E. A banner hangs next to them in full size, with the player's own look, name, level and rank.
3. **Buy** asks once more and says what will be left. Then the thing is theirs, the courier throws their arms up, and the same button puts it on.
4. The purse at the top opens a page that says what flying brings in, and what went in and out lately.
5. In the **Profile** the things from the shop are beside those that everybody has. What is theirs goes on from there, banners included. Anything else shows its price and leads to its place in the shop.

## What there is

Twenty-six things in five kinds, 27,950 Lumens together.

| | Everybody has | In the shop |
| --- | --- | --- |
| Banners | First Flight | Cinder Maw 300, Frosting Kingdom 500, Gilded Horizon 550, Neon Meridian 900, Aurora Moonwake 900, Abyssal Crown 950, Nebula Dreadnought 1,900, Stormcrown Sovereign 2,400 |
| Skins | Eight Courier paints and three for each of the nine new outfits | Sugar Rush 600, Cyberneon 1,100, Abyssal 1,100, Obsidian 1,900, Solaris 2,200, Prismatic 2,400 |
| Crests | The seven from before | Antlers 500, Dragon 900, Valkyrie 1,000, Starlight 1,800 |
| Scarves | The six from before | Chevrons 250, Lightning 450, Starfield 850, Prism 950 |
| Vapours | Vapour | Embers 300, Neon 550, Aurora 900, Stardust 1,800 |

A wrist vapour is what the wrists leave in the air at speed. One from the shop comes up sooner than vapour, and others see it too.

| Rarity | Price | Ranked races for one |
| --- | --- | --- |
| Standard | 250 to 300 | 5 |
| Rare | 450 to 600 | 9 |
| Epic | 850 to 1,100 | 17 |
| Legendary | 1,800 to 2,400 | 35 |

The last column counts nothing but the 58 Lumens that a ranked race pays on average. Medals and the first flight of a day make it quicker.

- Whatever could be worn before there was a shop is still free. Nobody lost anything.
- Bots only wear free things. So whatever comes from the shop is on somebody who has it.

### Offers

Four things a day are cheaper: the dearest of them by 30%, the others by 20%. The whole stock is one long row in no order, and each day takes the next four. So everything comes round about once a week, and nobody has to fear that they have missed it. Days are those of UTC, so an offer ends for everybody at once.

### Sets

Seven sets of three or four things that go together. A part costs a fifth less in its set, or what it costs today if that is less, and what somebody has already is left out of the bill.

## What flying pays

| Flight | Lumens |
| --- | --- |
| The first of a day, whatever it is | 75 |
| A medal, each once on every course | Bronze 20, Silver 40, Gold 80, Author 160 |
| A new best | 10, up to 100 a day |
| A ranked race, for whoever stays to the end | 40 for getting home, or 20 without. 6 for every place above the last, 20 for the win |
| A custom race, for whoever gets home | 15, and 5 for every person beaten. Up to 240 a day |

- Everybody starts with **600**, so there is something to buy at once. Players from before the shop got the same, and pay for every medal they had.
- A first gold brings bronze and silver along. All four on all thirteen courses come to 3,900.
- In a custom race bots are company, not competition. Ranked pays by the place, and AI racers hold places.
- The server pays, never the page. A flight alone is paid once the referee has believed it, and a race is counted by the server that ran it.
- The two limits are there so that friends who take turns winning in an empty lobby are better off flying.

What a flight has paid is on the results, on the verdict of a ranked race and on the table of a custom one, as a sum and what it is made of.

## Who decides what

- **The rules** are in `src/net/shop.js`, with the lists in `looks.js` and `banners.js` next to it. The server sells and pays by them and the page shows them, so the two cannot disagree. They import nothing of the page or the server.
- **The price** in a request is the one the player was shown. What a thing costs comes from the list on the server. If that is more, nothing is sold and the answer is `price`. If it is less, they pay less.
- **Buying** is one transaction: the balance is checked and lowered, the things are handed over and the books get a line, or none of it happens. Ten presses at once buy one thing once.
- **Wearing** goes through `dressed(look, owned, last)` wherever a look comes in: `PUT /api/me`, `POST /api/shop/equip`, and the `hello` and `profile` of a race. A part that its wearer does not own goes back to what they had on, or to what everybody starts with. So a changed page fools nobody but its owner.
- **A guest**, and everybody on a server without accounts, wears free things.

## The API

| Request | Body | Answer |
| --- | --- | --- |
| `GET /api/shop` | | `{ coins, owned, banner, daily, now, history }` |
| `POST /api/shop/buy` | `{ item, price }` | `{ coins, owned, banner, daily, now, got }` |
| `POST /api/shop/equip` | `{ item }` | `{ look, banner }` |

- `item` is a key: `skin:solaris`, `banner:cinder-maw`, or `set:sun` to buy a whole set. `owned` and `got` are lists of keys. What everybody has is never among them.
- `daily` says that the first flight of today has still to be paid. `now` is the time on the server, because the offers change with its day.
- `history` has the last twelve lines of the books: `{ at, amount, why, what }`. `why` is `welcome`, `medal`, `best`, `daily`, `ranked`, `race` or `buy`.
- `GET /api/me` has the same purse as `player.purse`, without the history.

| Status | `error` | When |
| --- | --- | --- |
| 402 | `short` | Too few Lumens |
| 404 | `nothing` | There is no such thing |
| 409 | `owned`, `price`, `locked` | They have it already, it costs more by now, or they wanted to put on what they do not own |

When buying fails for one of these the answer has the purse as well, so the page is right again. The other errors are those of every request, see [ACCOUNTS.md](ACCOUNTS.md#the-api).

A pay is `{ earned, parts: [{ why, what, amount }], coins }`, where `coins` is everything they have now. It comes with the answer to `POST /api/runs` as `pay`, and after a race as the message `earned` over the socket, which only its owner gets.

## On the server

`server/store.js` keeps the balance in `players.coins`. The tables:

| Table | Holds |
| --- | --- |
| `items` | What somebody bought, but for banners. Those are in `banners`, as before |
| `medals` | Which medals have been paid, for each player and course |
| `ledger` | Every sum that went in or out, with its reason. It forgets after 180 days, the balance does not |

```js
store.purse(id)            // { coins, owned, banner, daily, now }
store.owned(id)            // the keys of everything they bought
store.buy(id, key, price)  // { got } or { no: 'nothing' | 'owned' | 'price' | 'short' }
store.raced(id, map, coins)   // pays for a custom race
store.ledger(id, n = 12)   // the last lines of the books
// submit and settle pay for flights and ranked races inside their own transactions, and say what in `pay`
```

## On the page

| Part | File |
| --- | --- |
| What the page knows of the purse, also without a connection | `src/game/wallet.js` |
| The screen | `src/ui/Shop.js`, `src/ui/shop.css` |
| What it shows and says, as plain functions | `src/ui/shop-logic.js` |
| The room beside it and the banner that hangs there, shared with Profile | `src/ui/Showcase.js` |
| The courier in that room | `src/game/wardrobe.js` |
| Small pictures of everything | `src/ui/picture.js`, `face.js`, `cloth.js`, `trails.js`, `banners.js` with `banner-art.js` |
| A coin, a sum, and what a flight has paid | `src/ui/coin.js`, `src/ui/pay.js` |

- `ui.visit('shop')` opens it, and `dev/ui.html?screen=shop` shows it with a made-up account. `&coins=`, `&owned=`, `&see=skin:sugar` and `&sure` are at the top of `dev/accounts.js` and `dev/ui.js`.
- `onProfile` tells the game what to do with the courier: `try` with a look, or null for their own, `show` with the part to turn to, `turn` with pixels, and `cheer` after buying.
- What is animated in a banner stands still where nobody sees it, and all pictures are taken down once the screen has been left. Thousands of hidden shapes would still count each time the page changes, in flight too.

## Adding something

1. A line in `SKINS`, `CRESTS`, `SCARVES` or `VAPOURS` in `src/net/looks.js`, or in `BANNERS` in `src/net/banners.js`, with a new `id`, a name, a line about it, a rarity and a price. An id never changes its meaning, because it is saved and sent.
2. What it looks like in the air: `skins.js`, `crests.js`, `WEAVES` in `materials.js` or `AirTrails.js`, all in `src/actors/`. A weave and a trail are numbered by their place in the list.
3. What it looks like as a picture: `face.js`, `cloth.js`, `trails.js` or `banner-art.js` in `src/ui/`.
4. `npm test`. `tests/shop.test.mjs` and `tests/looks.test.mjs` fail for anything without a picture of its own, a body to wear or a price that goes with its rarity. The offers are drawn from the whole stock, so the test for them may ask for another `SEED`.
5. `dev/avatar.html` shows it on the courier in any light.
