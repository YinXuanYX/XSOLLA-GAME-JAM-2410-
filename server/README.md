# Race server

One Node process that runs the multiplayer rooms: clock, votes, bots, relics, hits, results and chat. `docs/MULTIPLAYER.md` has the rules and every message.

## Run it

```bash
npm run dev      # the game and the race server on one port
npm run preview  # the same for a built game
npm run race     # the race server alone, on 127.0.0.1:8787
```

It needs Node 20 or newer. Maps are built when the process starts, one after another. That takes about 5 seconds on a laptop, and a race that is ready sooner waits for its map. In `dev` and `preview` it happens when the first room opens. Restart after changing a course, because the bots fly the server's own copy.

| Variable | Default | |
| --- | --- | --- |
| `PORT`, `HOST` | `8787`, `127.0.0.1` | Where to listen |
| `RACE_ORIGINS` | empty | Sites that may connect, like `https://a.example,https://b.example`. Empty means the site it is served from. `*` means any |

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

The unit expects Node in `/usr/bin/node`. It runs as a throwaway user, reads only `/opt/soar-race` and is stopped at 400 MB.

Then deploy with `RACE_DIR` set. The script copies the server, installs what it needs, swaps it in, restarts it and waits until it answers. Without `RACE_DIR` it only copies the static files, as before.

```bash
DEPLOY_HOST=user@host DEPLOY_DIR=/var/www/site RACE_DIR=/opt/soar-race tools/deploy.sh
```

A restart ends the races that are on. Logs are in `journalctl -u soar-race`, one line for each problem.

## What it costs

```bash
node tools/load.mjs --rooms 6 --people 4 --seconds 60
```

Six rooms of four people with bots, all racing: about 7% of one core and 170 MB at most (i5-13500HX, Node 25). Each player receives 6 KB a second.

## Limits

They are in `LIMITS` at the top of `Hub.js`.

- 239 people and 40 rooms at once. One address may hold 24 connections and 6 rooms, and enter 30 rooms at once and then one every 2 seconds.
- A message is at most 1 KB. More than 12 a second, or 40 motion packets, are dropped, and a client that keeps at it is cut off.
- Five chat lines in 8 seconds for each person, 120 characters each. A room keeps the last 40 in memory and nothing goes to disk or the log. `CHAT` in `src/net/protocol.js` has these.
- A connection that falls behind skips motion packets. One that has not answered for 16 seconds is closed.
- Someone who has done nothing for 15 minutes is taken out of the room.
