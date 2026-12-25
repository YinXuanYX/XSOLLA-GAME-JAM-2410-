# Race server

One Node process that runs the multiplayer rooms: clock, votes, bots, relics, hits, results and chat. `docs/MULTIPLAYER.md` has the rules and every message. The same process keeps the accounts, the leaderboards, the ratings of Ranked, the purses of the shop and the friends, and `docs/ACCOUNTS.md`, `docs/RANKED.md`, `docs/SHOP.md` and `docs/FRIENDS.md` have those.

## Run it

```bash
npm run dev      # the game and the race server on one port
npm run preview  # the same for a built game
npm run race     # the race server alone, on 127.0.0.1:8787
```

It needs Node 20 or newer, and 22.16 or newer for accounts. On an older one the log says so and the races run without them, and without Ranked. Maps are built when the process starts, one after another. That takes about 5 seconds on a laptop, and a race that is ready sooner waits for its map. In `dev` and `preview` it happens when the first room opens. Restart after changing a course, because the bots fly the server's own copy.

| Variable | Default | |
| --- | --- | --- |
| `PORT`, `HOST` | `8787`, `127.0.0.1` | Where to listen |
| `RACE_ORIGINS` | empty | Sites that may connect, like `https://a.example,https://b.example`. Empty means the site it is served from. `*` means any |
| `SOAR_ORIGIN` | empty | The address players see, like `https://play.example.com`. Sign-in is off without it. Plain http only works for this machine |
| `STATE_DIRECTORY` | `.data` | Folder of the database `soar.db`, for `dev` and `preview` too. systemd sets it |
| `CREDENTIALS_DIRECTORY` | | Folder with Google's keys in a file named `google`. systemd sets it. Without it they are read from `server/google.json` |

`GET /race/health` answers `{ "ok": true, "rooms": 2, "players": 5 }`.

## Put it behind nginx

```nginx
# Inside the server block of the site. /race and /race/health go to Node, everything else stays static.
location /race {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_read_timeout 1h;
    proxy_send_timeout 1h;
    proxy_buffering off;
}
```

```nginx
# Next to it, for accounts and leaderboards. Node refuses bodies over 256 KB itself, with an answer the game understands.
location /api/ {
    access_log off;  # Google's callback contains a short-lived sign-in code.
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-For $remote_addr;
    client_max_body_size 1m;
    gzip on;
    gzip_types application/json;
}
```

`Host` lets the server tell its own site from others. `X-Forwarded-For` lets it count connections for each visitor, and is only believed when it comes from this machine.

## The old address

The game moved from `aero.yinxuan.work` to `soar.yinxuan.work` in December 2026. Browsers keep saves per address, so on the first visit `src/game/moved.js` opens `saves.html` at the old address in a hidden frame and takes the player's records, settings and name from it.

- The old address serves only `saves.html`, `saves.js` and `/race`, and redirects the rest.
- `saves.html` needs `frame-ancestors https://soar.yinxuan.work`, and the new address needs `frame-src https://aero.yinxuan.work`.
- Keep the old address and its certificate for as long as returning players should get their records.

## Install it once

```bash
sudo cp server/soar-race.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable soar-race
```

The unit expects Node in `/usr/bin/node`. It runs as a throwaway user, reads only `/opt/soar-race`, writes only `/var/lib/soar-race` and is stopped at 400 MB.

Then deploy with `RACE_DIR` set. The script copies the server, installs what it needs, swaps it in, restarts it and waits until it answers. Without `RACE_DIR` it only copies the static files, as before.

```bash
DEPLOY_HOST=user@host DEPLOY_DIR=/var/www/site RACE_DIR=/opt/soar-race tools/deploy.sh
```

A `server/google.json` in the folder is left out, because other users of the host could read it there. The keys have their own place, see below.

A restart ends the races that are on. Logs are in `journalctl -u soar-race`, one line for each problem.

## Accounts

### Switch them on once

1. In the [Google Cloud console](https://console.cloud.google.com/auth/clients) make an OAuth client of the type "Web application". Its redirect address is `https://soar.yinxuan.work/api/auth/google/callback`. The only scope is `openid`. Publish the app, or only its test users can sign in.
2. Download the client's JSON file and put it on the server, readable by root alone:

   ```bash
   sudo install -D -m 600 -o root -g root client_secret_*.json /etc/soar/google.json
   ```
3. Check `SOAR_ORIGIN` in `soar-race.service`, install the unit again as above, and add the `/api/` block to nginx.
4. `sudo systemctl restart soar-race`, then `journalctl -u soar-race | grep api:` says `sign-in is on for https://soar.yinxuan.work`.

Without the file or the address, sign-in is off and the races run as before.

While developing no keys are needed. `npm run dev` lets everyone in without asking, as the player `dev`, or as `ann` through `/api/auth/google?as=ann`. To try the real thing, save the file as `server/google.json` and add `http://localhost:3000/api/auth/google/callback` to the client.

### The database

`/var/lib/soar-race/soar.db`, one SQLite file. It holds the players with their sessions, settings, best runs and ghosts, for Ranked their ratings, levels, banners and the races of the last 180 days, for the shop their Lumens, what they bought and what came and went in 180 days, and who is friends with whom. A ranked race takes about half a KB.

A release that needs more tables adds them when it starts, all of it or nothing. The one with the shop also gives every player there is a friend code, 600 Lumens and the pay for the medals they have. For 5,000 players with 30,000 runs that takes about 2 s, once.

Once a day it is copied next to itself, to `soar.db.copy0` up to `soar.db.copy6` in turn. `sudo ls -lt /var/lib/soar-race/` shows which is the newest. They are on the same disk, so keep one elsewhere too if the records matter.

To go back to a copy:

```bash
sudo systemctl stop soar-race
sudo sh -c 'cd /var/lib/soar-race && rm -f soar.db-wal soar.db-shm && cp -a soar.db.copy3 soar.db'
sudo systemctl start soar-race
```

Accounts that were deleted after that day are back then, and have to be deleted again.

Deleting an account also writes the file anew, because SQLite now and then leaves a copy behind when it moves a row. That takes about 7 ms for each MB and the races wait for it, so with more than 16 MB it is left out. From then on do it by hand every few weeks:

```bash
sudo systemctl stop soar-race
sudo node -e "new (require('node:sqlite').DatabaseSync)('/var/lib/soar-race/soar.db').exec('VACUUM')"
sudo systemctl start soar-race
```

### Go back

Keep the two files that change on the host before you switch accounts on:

```bash
sudo cp -a /etc/systemd/system/soar-race.service /root/soar-race.service.before-accounts
sudo cp -a /etc/nginx/conf.d/soar.yinxuan.work.conf /root/soar.conf.before-accounts
```

From the smallest step to the largest. None of them loses a record, and after each the game can be played and raced as before.

1. **Accounts misbehave.** Take the `/api/` block out of nginx, then `sudo nginx -t && sudo systemctl reload nginx`. No restart, so no race ends. The page plays on as if there were no accounts, and what players do meanwhile stays in their browsers and is sent once the block is back.
2. **Only signing in misbehaves.** `sudo mv /etc/soar/google.json /etc/soar/google.json.off && sudo systemctl restart soar-race`. Nobody new gets in, and those who are signed in stay so.
3. **The unit does not start.** Copy the old one back, `sudo systemctl daemon-reload && sudo systemctl restart soar-race`. Races run and sign-in is off.
4. **The whole release.** Deploy the last release again with `tools/deploy.sh`, page and server together, because they have to agree on `VERSION`. It runs with the new unit too. It leaves `/var/lib/soar-race` alone and reads the saves the new page wrote. A release from before the shop does not open a database that this one has used. The log says that it is version 3, accounts are off, and all of them are there again with the next release. So keep a copy of `soar.db` from before the first start if you may want to go back for good.
5. **The database is damaged.** Go back to a copy, as above under The database.

Install the unit from git and not from a folder on Windows, where it has Windows line endings: `git show HEAD:server/soar-race.service | ssh user@host 'sudo tee /etc/systemd/system/soar-race.service >/dev/null'`.

### When something is down

| What | What players notice | Afterwards |
| --- | --- | --- |
| Google | Signing in brings them back to the game with a line that it did not work. Nothing else, because sessions are ours | Nothing to do |
| The database cannot be opened, or Node is too old | The server starts without accounts, one line in the log. Flying and custom lobbies work, Ranked says that it is off, and in the shop everything can be tried on but not bought | Put it right and restart |
| The database is held by another program | Saving fails and the page tries again later. A ranked race that ends then changes no rating, and no race pays. Reading and races go on, but each attempt to save holds the races up for half a second. So never leave a transaction open by hand | It goes on by itself |
| The server or `/api/` | Everything but online races works, and results wait in the browser | The page tries again after 2 seconds, and at least every 5 minutes |

### Take a run off a board

The first command shows the board of map 3 with the id of each player. The second takes that player's run off it. Both work while the server runs, and the same player cannot send a run as good as that one again.

```bash
cd /opt/soar-race
sudo node server/store.js /var/lib/soar-race/soar.db 3
sudo node server/store.js /var/lib/soar-race/soar.db 3 JjpInItlYDVH
```

The log has a line for each flight the referee refused and why, like `api: a flight on Cinder Maw was refused, speed`.

## What it costs

```bash
node tools/load.mjs --rooms 6 --people 4 --seconds 60
```

Six rooms of four people with bots, all racing: about 7% of one core and 170 MB at most (i5-13500HX, Node 25). Each player receives 6 KB a second.

Accounts add about 3 MB when the server starts. Flights are checked in a thread of their own (`Checker.js`), which starts with the first one and then keeps about 80 MB. On the live server a flight in Stormchase takes 0.13 to 0.16 s to check, because its course is built first. The races go on meanwhile: they are held up for a few milliseconds, where they used to stand still for all of it. Writing down a ranked race takes less than 1 ms, and reading somebody's history or a ranked leaderboard about 1 ms.

Building the maps is what takes memory. With twelve race maps the live server holds 271 MB, and 355 MB once flights are being checked. `MemoryHigh` in the unit is 500 MB, and Linux slows the server down above that, long before `MemoryMax` stops it at 650 MB. After a release with a new map look at `systemctl show soar-race -p MemoryPeak`.

## Limits

They are in `LIMITS` at the top of `Hub.js`, those for `/api/` in `accounts.js`, and those for the line between friends in `Social.js`.

- 239 people and 40 rooms at once. One address may hold 24 connections and 6 rooms, and enter 30 rooms at once and then one every 2 seconds.
- A message is at most 1 KB. More than 12 a second, or 40 motion packets, are dropped, and a client that keeps at it is cut off.
- Five chat lines in 8 seconds for each person, 120 characters each. A room keeps the last 40 in memory and nothing goes to disk or the log. `CHAT` in `src/net/protocol.js` has these.
- A connection that falls behind skips motion packets. One that has not answered for 16 seconds is closed.
- Someone who has done nothing for 15 minutes is taken out of the room.
- For `/api/`, one address may ask 400 times at once and then 20 times a second, and sign in 30 times at once and then once every 4 seconds. One player may ask 120 times at once and then twice a second, and send a run for every map twice over, plus 20, and then one every 2 seconds.
- In the shop one player may buy or put on 30 things at once and then one every 2 seconds. Changing who is a friend goes 40 times at once and then every 2 seconds, looking for somebody 30 times at once and then once a second.
- Every page of somebody who is signed in holds one more socket, for news of friends: 8 for each account, 80 for one address and 2,000 in all. Nginx passes it on with the block for `/race` above, and counts it twice against its `worker_connections`, which are 512 to 1,024 for each worker as installed. So raise those before hundreds are signed in at once. A page that finds no place asks again a minute later, and everything but the news works without.
