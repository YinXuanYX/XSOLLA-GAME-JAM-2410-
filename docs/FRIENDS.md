# Friends

Goal: fly with the people you know without sending links around. You see who is online, press **Invite**, they press **Join**, and both are in the same lobby.

Friends need an account, because they have to be somebody's. Thirty for each player is the most. Links and codes work as before, for everybody.

## What a player does

1. **Friends** at the top right of the title screen, the courses, the profile, the shop and Ranked, or key F there and on every results screen. A green light with a number says how many are online, a red badge how many wait for an answer. It opens a drawer on the right, and the screen stays in view beside it.
2. **Friends**: who is online comes first, with where they are, how many seats are taken there, and their rank. **Join** goes to them, **Invite** brings them over. Whoever is offline has the time they were last online. A name unfolds into their card: banner, level, both ranks, friend code and **Remove friend**, which asks once more. From eight friends on a field finds one by name.
3. **Requests**: game invites, friend requests, and the requests one has sent.
4. **Add friend**: the player's own friend code with **Copy code**, and one field for a name or a code. Names are looked up while they are typed. With a whole code in the field **Send request** lights up and needs no search.
5. Somebody who is not a friend yet has a mark beside their name in the lobby, in the party, on the verdict and on the leaderboards. Pressing it asks them.

A guest reads what friends are good for, and signs in on the spot.

## Bringing somebody along

Whatever invites is green and has a plus, and shows how many friends are online:

- In a custom lobby that is **Invite friends** beside the code, and the first free seat of the list. A click on any other free seat does the same. Friends take the seats of bots, so with bots on every seat the button lies between them and the people. Only a phone held upright has no room for it then.
- In Ranked it is both places beside the banner and **Invite friends** on the plate of the party. In a closed party only the leader can invite, and the places tell the others so.

All of them open the drawer. Over the friends it then says what they are invited to, with the seats, the code and the link for whoever is not on the list:

| Where | What stands there |
| --- | --- |
| In the menus | That **Invite** opens a custom lobby for both |
| Custom lobby, party | Its name, how many are in, its code, and **Copy invite link**. In a closed party the leader opens it with that |
| It is full, or closed by somebody else | Just that. No link, and no friend has **Invite** |
| Nobody is online, or on the list | The link as the main thing to press, and **Add a friend**. In the menus **Create lobby** |
| A guest | The link, and the way to sign in under it |

Whoever comes by the link and finds the lobby full or gone lands on **Custom lobby** and reads why, right under its title. For a party that line is under the big button of Ranked.

## An invitation

| Step | What happens |
| --- | --- |
| Sent | From a lobby or a party, to a friend who is online. Without either, **Invite** opens a custom lobby for both first |
| Shown | A card slides in at the top right with a chime: **Game invite**, who, their rank, where to, how many are in, and how many seconds it has left. **Join** and **Decline**, or Y and N. It never takes the focus. A friend request has the same card with **Accept** and **Ignore** |
| In flight | One quiet line without buttons, which says where to find it after the race. The card comes on the next screen that can do with one |
| Not answered | After 30 s the card is gone, and the invitation waits under **Requests** for the rest of its five minutes |
| Taken up | Whatever they were in ends, and they are in that lobby or party. Only a ranked race is flown to its end first |
| Answered | The sender reads that they are joining, or that they have declined |

An invitation is a pass as well. It lets that one friend into a party that its leader keeps closed, and into nothing else.

| Rule | Value |
| --- | --- |
| Lives for | 5 minutes, or until its sender leaves the place or the place is gone |
| Same friend again | After 20 s, or a minute after they said no |
| From one friend | One at a time. The last one is where they are now |
| Waiting for one person | 8 at most |
| Into a closed party | Only from its leader |
| Refused when | They are not friends, the place is full, or the friend is offline or there already |

The numbers are in `INVITE` in `src/net/friends.js`.

## Becoming friends

- Every account has a **friend code** of six letters and digits, like `K7M9PQ`. There are no vowels in it, so no word can come up, and nothing that looks like something else. Capital or small makes no difference.
- Asking somebody who has asked already makes both friends at once.
- The limit of 30 counts on both sides, inside the transaction that adds them. Whoever has no place left stays off the other list too.
- 30 requests of one's own can be open, and 60 from others. They are forgotten after 180 days.
- Turning a request down is not announced to anybody.
- Deleting an account takes it off every list.

## Who learns what

| | Everybody who is signed in | Friends |
| --- | --- | --- |
| Name, friend code, colour, look, banner, level, ranks | By searching | Yes |
| Whether they are here, where, and when they were last here | No | Yes |
| The code of the lobby or party they are in | No | When there is a place for a friend. Never that of a closed party |

- Google's number, settings and Lumens are in none of the answers.
- At the seats of a lobby, a party or a race a page learns which of them belong to accounts and what they are to its player. It only gets the id of an account when that is a friend's, so nobody can collect strangers. To ask one of them, the page names the seat.

## Where somebody is

```js
status = { state: 'online' }                                       // in the menus, or in a flight alone
       | { state: 'lobby', code?, count, max, joinable }           // a custom lobby, or its results
       | { state: 'party', code?, count, max, mode, open, joinable }   // in Ranked, between races
       | { state: 'racing', code?, count?, max?, mode?, joinable }
       | { state: 'offline', seenAt? }
```

- `code` is there when a friend can go without being asked, which is what `joinable` says. A party that is searching, or somebody alone in solo, is left in peace.
- With several pages open the first of racing, party, lobby and online counts.
- A page that is reloaded does not go offline: that takes five seconds.

## How it works

Every signed-in page keeps a small socket to `/race?social=<VERSION>`, next to the one it races with. It never takes a seat, and it never throws anybody out of one. So one account can have the game open in several tabs, and all of them ring. Who somebody is comes from the session cookie, by the same rule as for a race.

Who is friends with whom changes over `/api/friends`. When the race server runs in the same process, which it always does, it tells both sides at once.

### The API

All of it needs an account. The answers to everything but the search have the lists as they are now.

| Request | Body | Answer |
| --- | --- | --- |
| `GET /api/friends` | | `{ code, limit, friends, incoming, outgoing }` |
| `GET /api/friends/search?q=<words>` | | `{ pilots }`, twelve at most, for two letters or more of a name, or a whole code |
| `POST /api/friends/request` | `{ code }` or `{ playerId }` | and `done`: `sent`, or `friends` when they had asked already, and `who`: their id |
| `POST /api/friends/accept` | `{ playerId }` | and `done: 'friends'`, `who` |
| `POST /api/friends/decline` | `{ playerId }` | and `done: 'declined'`, `who`. Also takes back a request of one's own |
| `DELETE /api/friends/<playerId>` | | and `done: 'removed'`, `who` |

- A pilot is `{ id, name, friendCode, color, look, banner, xp, soloRank, teamRank }`. A friend also has `since`, `seenAt` and `status`, a request `at`, and somebody who was found `relation`: `friend`, `incoming`, `outgoing` or null.
- The words for what can go wrong are in `NO_FRIEND` in `src/net/friends.js`: `self`, `nobody` (404), `already`, `asked`, `full` (one's own list), `theirs` (the other's), `many`, `busy`, `nothing` (404), and `bad`, `guest` and `often` as everywhere. The rest are 409.
- One player may change something 40 times at once and then every 2 seconds, and search 30 times at once and then once a second. Invitations and asking somebody at another seat go over the socket: 20 at once and then one every 2 seconds.

### The socket for friends

| From the page | |
| --- | --- |
| `ping` | `t`, sent back in `pong` |
| `answer` | `id` of the invitation, `join` |

| From the server | |
| --- | --- |
| `social` | Right after the call: `now`, `friends` as `{ [id]: status }`, and the `invites` that can still be answered |
| `presence` | `id`, `status`: a friend is somewhere else |
| `invited` | `invite`, a new one, or one that has changed under the same id |
| `uninvited` | `id`: it is over, or was answered in another tab |
| `friends` | `why`: `asked` or `accepted`, with `who`, or `changed`. The page asks for the lists again |

```js
invite = { id, from: { id, name, color, look, rank }, kind: 'room' | 'party', code, mode, count, max, expiresAt }
```

The server hangs up with a code of `CLOSED` when calling again is no use: 4001 nobody is signed in, 4002 another `VERSION`, 4003 this account has eight pages open already.

### On the socket of a race

| `type` | |
| --- | --- |
| `invite` | From the page: `to`, the account of a friend. Answered with `invite-sent` (`to`, `until`: not again before then) or `invite-no` (`to`, `why`, `text`) |
| `invite-answer` | What came of it: `to`, `name`, `join` |
| `befriend` | From the page: `id`, a seat. Answered with `befriended` (`id`, `done` or `no` with `text`) |
| `pilots` | `code`, `seats` as `{ [seat]: 'new' \| 'incoming' \| 'outgoing' \| 'friend' }`, and `friends`, the ids of those at the other seats who are friends |

## Module contract

### On the server

`server/store.js` has the tables `friends`, one row for each direction, and `requests`. Both go with the account.

```js
store.ask(id, other)  store.accept(id, other)     // { done: 'sent' | 'friends' } or { no }
store.decline(id, other)  store.unfriend(id, other)   // whether there was anything
store.friends(id)     // { friends, incoming, outgoing }
store.circle(id)      // Map of the ids of all of them -> 'friend' | 'incoming' | 'outgoing'
store.find(id, words) // pilots by name or code, without oneself
store.whoHas(code)    // the account with that friend code
```

`server/Social.js` has the same four changes with the news that goes with them, and everything that is live: pages, places and invitations. It looks twice a second at who is where and only says what has changed. Nothing of it is stored but when somebody was last here.

### On the page

| Part | File |
| --- | --- |
| Lists, places, invitations, and the line to the server | `src/game/friends.js` |
| The drawer with the list | `src/ui/Friends.js`, `src/ui/friends.css` |
| What it says, as plain functions | `src/ui/friends-logic.js` |
| The cards | `src/ui/Knocks.js` |
| Its signs, portraits and buttons, also for the lobby and Ranked | `src/ui/crew-art.js` |
| The mark beside a name | `src/ui/bond.js` |
| Going to a friend, bringing one over | `visit`, `host`, `invite` and `befriend` in `src/race/RaceMode.js` |

- `friends.listen(ear)` says what has changed: `lists`, `places`, `invites`, `around` or `news`. The top of the file has all of it.
- `main.js` hands the owner to the screens with `ui.join({ friends, ... })`.
- A place has one colour on every screen: green for online, sky for a custom lobby, gold for a party of Ranked, coral for a race, grey for offline. The ring of a portrait also has a sign of its own shape for each, so nobody needs to tell the colours apart.
- A green button calls somebody over: **Invite**, **Add friend**, **Accept**. A button that goes somewhere has the colour of that place: **Join**. **Decline** and **Cancel** are quiet. What has been pressed becomes a word in the same place, such as **Invited**.
- Names come from other people, so they are only ever set as text.
- Somebody who signs in while they are in a custom lobby keeps their seat. The page calls again, and the server knows them from then on.

## Trying it

`npm run dev`, then `http://ann.localhost:3000/api/auth/google?as=ann` and `http://ben.localhost:3000/api/auth/google?as=ben` in two windows. Each of these addresses keeps its own account.

`dev/ui.html?friends=12&asks=2&invites=1&crew=list` shows the drawer with made-up people, and the options are at the top of `dev/friends.js`. `dev/race.html?screen=lobby&private&host&hold&as=in&friends=12&crew=list` opens it from a lobby, and `dev/ranked.html?screen=team&friends=12&crew=list` from a party.

| Check | What it plays |
| --- | --- |
| `node dev/account.check.mjs friends news` | The drawer and the cards against a pretend account |
| `node dev/race.check.mjs invite` | Inviting from a lobby and from a party |
| `node dev/people.check.mjs friends invite flight drawer` | All of it with real browsers and a real server |
