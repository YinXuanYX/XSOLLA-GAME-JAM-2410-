import { createHash, randomBytes, randomInt } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import * as sqlite from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { medalFor, slotOf } from '../src/game/save.js';
import { DEFAULT_BANNER, bannersOf, cleanBanner, isBanner } from '../src/net/banners.js';
import { MAX_ASKED, MAX_ASKING, MAX_FRIENDS, SEARCH, TAG_LENGTH, TAG_LETTERS, cleanTag, isTag } from '../src/net/friends.js';
import { MODES, advance, fresh } from '../src/net/ranked.js';
import { BEST, DAILY, ENDLESS, MEDAL_PAY, RACE, WELCOME, billFor, dayOf, isThing, medalsUpTo } from '../src/net/shop.js';
import { COURSES, COURSE_LIST } from '../src/world/courses.js';
import { SESSION_MS } from './limits.js';

const DAY = 86400000;
const COPIES = 7;
const ROWS = 100;
const HISTORY = 180 * DAY;   // how long ranked races, the ledger and unanswered requests are remembered. What a race did to a rating stays
const SMALL = 4096;          // pages, 16 MB in all. Writing them anew takes about a tenth of a second

// One step for each version of the file, in order. A step that has shipped is never edited, a change is a new one.
const STEPS = [`
  CREATE TABLE players (
    id TEXT PRIMARY KEY, google TEXT NOT NULL UNIQUE, name TEXT, color INTEGER, look TEXT, settings TEXT
  ) STRICT, WITHOUT ROWID;
  CREATE TABLE sessions (
    hash BLOB PRIMARY KEY, player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, until INTEGER NOT NULL
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX sessions_of ON sessions (player);
  -- mark is seconds, or metres below zero in Endless, so that less is always better
  CREATE TABLE runs (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, slot TEXT NOT NULL, mark REAL NOT NULL, splits TEXT NOT NULL, at INTEGER NOT NULL,
    PRIMARY KEY (player, slot)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX board ON runs (slot, mark, at, player);
  -- apart from the runs, because a board reads a hundred of those and no ghost
  CREATE TABLE ghosts (
    player TEXT NOT NULL, slot TEXT NOT NULL, ghost TEXT NOT NULL,
    PRIMARY KEY (player, slot), FOREIGN KEY (player, slot) REFERENCES runs ON DELETE CASCADE
  ) STRICT;
  -- runs that were taken off a board by hand, or the browser that holds one would put it back
  CREATE TABLE barred (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, slot TEXT NOT NULL, mark REAL NOT NULL, PRIMARY KEY (player, slot)
  ) STRICT, WITHOUT ROWID;
`, `
  ALTER TABLE players ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;
  -- the banner they hang, null for the one everybody starts with
  ALTER TABLE players ADD COLUMN banner TEXT;
  -- what somebody owns besides that one
  CREATE TABLE banners (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, banner TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, banner)
  ) STRICT, WITHOUT ROWID;
  -- rank is null until somebody is placed. updated_at is when elo last changed, so among equals whoever had it first is ahead
  CREATE TABLE ratings (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, mode TEXT NOT NULL, elo INTEGER NOT NULL, peak_elo INTEGER NOT NULL, rank INTEGER, held INTEGER NOT NULL,
    games INTEGER NOT NULL, wins INTEGER NOT NULL, podiums INTEGER NOT NULL, streak INTEGER NOT NULL, placements_done INTEGER NOT NULL, updated_at INTEGER NOT NULL,
    PRIMARY KEY (player, mode)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX ladder ON ratings (mode, elo DESC, updated_at, player, rank) WHERE rank IS NOT NULL;
  -- ranked races. field has the place and side of everybody, and a name for AI racers alone. The people are in racers and are
  -- named by their account, so somebody who deletes it leaves an empty place
  CREATE TABLE races (
    id INTEGER PRIMARY KEY, mode TEXT NOT NULL, map INTEGER NOT NULL, at INTEGER NOT NULL, score TEXT, field TEXT NOT NULL
  ) STRICT;
  CREATE INDEX races_at ON races (at);
  CREATE TABLE racers (
    race INTEGER NOT NULL REFERENCES races ON DELETE CASCADE, player TEXT NOT NULL REFERENCES players ON DELETE CASCADE,
    place INTEGER NOT NULL, time REAL, elo INTEGER NOT NULL, delta INTEGER NOT NULL, quit INTEGER NOT NULL, PRIMARY KEY (race, player)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX racers_of ON racers (player, race);
`, `
  -- the Lumens somebody has. How they came and went is in the ledger, which forgets, so this number is the one that counts
  ALTER TABLE players ADD COLUMN coins INTEGER NOT NULL DEFAULT 0;
  -- the last day that has paid for its first flight, counted from 1970
  ALTER TABLE players ADD COLUMN flew_on INTEGER NOT NULL DEFAULT 0;
  -- what friends type to find them, and when they were last here
  ALTER TABLE players ADD COLUMN friend_code TEXT;
  ALTER TABLE players ADD COLUMN seen_at INTEGER NOT NULL DEFAULT 0;
  CREATE UNIQUE INDEX friend_codes ON players (friend_code);
  -- the names by themselves, or a search would read through everybody's settings
  CREATE INDEX players_named ON players (name);
  -- what somebody has bought to wear. Banners are in their own table
  CREATE TABLE items (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, kind TEXT NOT NULL, item TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (player, kind, item)
  ) STRICT, WITHOUT ROWID;
  -- every Lumen earned and spent. why is one of welcome, medal, best, daily, ranked, race and buy, and what says which
  CREATE TABLE ledger (
    id INTEGER PRIMARY KEY, player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, at INTEGER NOT NULL, amount INTEGER NOT NULL, why TEXT NOT NULL, what TEXT
  ) STRICT;
  CREATE INDEX ledger_of ON ledger (player, at);
  CREATE INDEX ledger_at ON ledger (at);
  -- medals that have paid, each once on each course
  CREATE TABLE medals (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, slot TEXT NOT NULL, medal TEXT NOT NULL, PRIMARY KEY (player, slot, medal)
  ) STRICT, WITHOUT ROWID;
  -- two rows for two friends, one each way round
  CREATE TABLE friends (
    player TEXT NOT NULL REFERENCES players ON DELETE CASCADE, friend TEXT NOT NULL REFERENCES players ON DELETE CASCADE, since INTEGER NOT NULL, PRIMARY KEY (player, friend)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX friends_of ON friends (friend);
  CREATE TABLE requests (
    sender TEXT NOT NULL REFERENCES players ON DELETE CASCADE, target TEXT NOT NULL REFERENCES players ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (sender, target)
  ) STRICT, WITHOUT ROWID;
  CREATE INDEX requests_to ON requests (target);
`];

// What a step does for the players who are there already, where SQL alone cannot. It is part of the step.
const MOVES = {
  // Everybody gets a friend code and what a newcomer gets, and is paid for the medals they have.
  3(db, now) {
    const taken = db.prepare('SELECT 1 FROM players WHERE friend_code = ?'), give = db.prepare('UPDATE players SET friend_code = ?, coins = coins + ? WHERE id = ?');
    const book = db.prepare('INSERT INTO ledger (player, at, amount, why, what) VALUES (?, ?, ?, ?, ?)'), medal = db.prepare('INSERT INTO medals (player, slot, medal) VALUES (?, ?, ?)');
    const runs = db.prepare('SELECT slot, mark FROM runs WHERE player = ?'), courses = new Map(COURSE_LIST.map((course) => [String(slotOf(course)), course]));
    for (const { id } of db.prepare('SELECT id FROM players').all()) {
      let coins = WELCOME;
      book.run(id, now, WELCOME, 'welcome', null);
      for (const { slot, mark } of runs.all(id)) {
        const course = courses.get(slot), best = course ? medalFor(course, Math.abs(mark)) : 'none', won = medalsUpTo(best);
        for (const m of won) medal.run(id, slot, m);
        const due = won.reduce((sum, m) => sum + MEDAL_PAY[m], 0);
        if (due) book.run(id, now, due, 'medal', `${best}:${course.id}`);
        coins += due;
      }
      give.run(newTag((tag) => taken.get(tag)), coins, id);
    }
  },
};

// A friend code that nobody has.
function newTag(taken) {
  for (;;) {
    const tag = Array.from({ length: TAG_LENGTH }, () => TAG_LETTERS[randomInt(TAG_LETTERS.length)]).join('');
    if (!taken(tag)) return tag;
  }
}

const AHEAD = '(mark, at, player) < (SELECT mark, at, player FROM runs WHERE player = $player AND slot = $slot)';
const ABOVE = '(-elo, updated_at, player) < (SELECT -elo, updated_at, player FROM ratings WHERE player = $player AND mode = $mode)';
// Somebody as their friends see them.
const rankIn = (mode) => `(SELECT rank FROM ratings WHERE ratings.player = players.id AND mode = '${mode}')`;
const FRIEND = `players.id, name, friend_code AS friendCode, color, look, banner, xp, ${rankIn('solo')} AS soloRank, ${rankIn('team')} AS teamRank`;
const SQL = {
  known: 'SELECT id FROM players WHERE google = ?',
  join: 'INSERT INTO players (id, google, friend_code, coins, seen_at) VALUES (?, ?, ?, ?, ?)',
  player: 'SELECT id, name, color, look, settings FROM players WHERE id = ?',
  keep: 'UPDATE players SET name = $name, color = $color, look = $look, settings = $settings WHERE id = $id',
  erase: 'DELETE FROM players WHERE id = ?',
  size: 'PRAGMA page_count',
  open: 'INSERT INTO sessions (hash, player, until) VALUES (?, ?, ?)',
  session: 'SELECT player, until FROM sessions WHERE hash = ? AND until > ?',
  extend: 'UPDATE sessions SET until = ? WHERE hash = ?',
  close: 'DELETE FROM sessions WHERE hash = ?',
  sweep: 'DELETE FROM sessions WHERE until <= ?',
  run: 'SELECT mark FROM runs WHERE player = ? AND slot = ?',
  runs: 'SELECT slot, mark, splits, ghost FROM runs LEFT JOIN ghosts USING (player, slot) WHERE player = ?',
  write: `INSERT INTO runs (player, slot, mark, splits, at) VALUES ($player, $slot, $mark, $splits, $at)
    ON CONFLICT (player, slot) DO UPDATE SET mark = excluded.mark, splits = excluded.splits, at = excluded.at`,
  draw: 'INSERT INTO ghosts (player, slot, ghost) VALUES (?, ?, ?) ON CONFLICT (player, slot) DO UPDATE SET ghost = excluded.ghost',
  remove: 'DELETE FROM runs WHERE player = ? AND slot = ?',
  bar: 'INSERT INTO barred (player, slot, mark) VALUES (?, ?, ?) ON CONFLICT (player, slot) DO UPDATE SET mark = excluded.mark',
  barred: 'SELECT 1 FROM barred WHERE player = ? AND slot = ? AND mark >= ?',
  count: 'SELECT count(*) AS n FROM runs WHERE slot = ?',
  place: `SELECT count(*) + 1 AS n FROM runs WHERE slot = $slot AND ${AHEAD}`,
  board: `SELECT id, name, color, look, mark, at FROM runs JOIN players ON players.id = runs.player WHERE slot = ? ORDER BY mark, at, player LIMIT ${ROWS}`,
  pilot: 'SELECT id, name, color, look, banner, xp FROM players WHERE id = ?',
  rating: 'SELECT elo, peak_elo AS peak, rank, held, games, wins, podiums, streak, placements_done AS placed FROM ratings WHERE player = ? AND mode = ?',
  rate: `INSERT INTO ratings (player, mode, elo, peak_elo, rank, held, games, wins, podiums, streak, placements_done, updated_at)
    VALUES ($player, $mode, $elo, $peak, $rank, $held, $games, $wins, $podiums, $streak, $placed, $at)
    ON CONFLICT (player, mode) DO UPDATE SET elo = excluded.elo, peak_elo = excluded.peak_elo, rank = excluded.rank, held = excluded.held, games = excluded.games, wins = excluded.wins,
      podiums = excluded.podiums, streak = excluded.streak, placements_done = excluded.placements_done, updated_at = iif(elo = excluded.elo, updated_at, excluded.updated_at)`,
  earn: 'UPDATE players SET xp = xp + ? WHERE id = ?',
  file: 'INSERT INTO races (mode, map, at, score, field) VALUES ($mode, $map, $at, $score, $field)',
  enter: 'INSERT INTO racers (race, player, place, time, elo, delta, quit) VALUES ($race, $player, $place, $time, $elo, $delta, $quit)',
  flown: 'SELECT map FROM racers JOIN races ON races.id = racers.race WHERE player = ? ORDER BY race DESC LIMIT ?',
  flights: 'SELECT race, mode, map, at, score, field, place, time, elo, delta, quit FROM racers JOIN races ON races.id = racers.race WHERE player = ? ORDER BY race DESC LIMIT ?',
  names: 'SELECT place, name FROM racers JOIN players ON players.id = racers.player WHERE race = ?',
  alone: 'DELETE FROM races WHERE id IN (SELECT race FROM racers WHERE player = $player) AND NOT EXISTS (SELECT 1 FROM racers WHERE race = races.id AND player <> $player)',
  fade: 'DELETE FROM races WHERE at <= ?',
  placed: 'SELECT count(*) AS n FROM ratings WHERE mode = ? AND rank IS NOT NULL',
  rung: `SELECT count(*) + 1 AS n FROM ratings WHERE mode = $mode AND rank IS NOT NULL AND ${ABOVE}`,
  ladder: `SELECT id, name, color, look, banner, xp, elo, rank, games, wins, podiums FROM ratings JOIN players ON players.id = ratings.player
    WHERE mode = ? AND rank IS NOT NULL ORDER BY elo DESC, updated_at, player LIMIT ${ROWS}`,
  banners: 'SELECT banner FROM banners WHERE player = ?',
  grant: 'INSERT INTO banners (player, banner, at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
  wear: 'UPDATE players SET banner = ? WHERE id = ?',
  purse: 'SELECT coins, banner, flew_on FROM players WHERE id = ?',
  items: 'SELECT kind, item FROM items WHERE player = ?',
  stock: 'INSERT INTO items (player, kind, item, at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING',
  pay: 'UPDATE players SET coins = coins + ? WHERE id = ?',
  spend: 'UPDATE players SET coins = coins - $price WHERE id = $id AND coins >= $price',
  today: 'UPDATE players SET flew_on = $day WHERE id = $id AND flew_on < $day',
  medal: 'INSERT INTO medals (player, slot, medal) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
  book: 'INSERT INTO ledger (player, at, amount, why, what) VALUES (?, ?, ?, ?, ?)',
  brought: 'SELECT coalesce(sum(amount), 0) AS n FROM ledger WHERE player = ? AND at >= ? AND why = ?',
  entries: 'SELECT at, amount, why, what FROM ledger WHERE player = ? ORDER BY at DESC, id DESC LIMIT ?',
  forget: 'DELETE FROM ledger WHERE at <= ?',
  tag: 'SELECT friend_code AS tag FROM players WHERE id = ?',
  tagged: 'SELECT id FROM players WHERE friend_code = ?',
  seen: 'UPDATE players SET seen_at = ? WHERE id = ?',
  named: `SELECT id FROM players WHERE name LIKE $any ESCAPE '\\' AND id <> $id ORDER BY name LIKE $start ESCAPE '\\' DESC, length(name), name, id LIMIT ${SEARCH.most}`,
  friend: `SELECT ${FRIEND} FROM players WHERE id = ?`,
  friends: `SELECT ${FRIEND}, seen_at AS seenAt, since FROM friends JOIN players ON players.id = friend WHERE player = ? ORDER BY name COLLATE NOCASE, players.id`,
  incoming: `SELECT ${FRIEND}, at FROM requests JOIN players ON players.id = sender WHERE target = ? ORDER BY at DESC, players.id`,
  outgoing: `SELECT ${FRIEND}, at FROM requests JOIN players ON players.id = target WHERE sender = ? ORDER BY at DESC, players.id`,
  circle: `SELECT friend AS id, 'friend' AS as_ FROM friends WHERE player = $id UNION ALL SELECT sender, 'incoming' FROM requests WHERE target = $id
    UNION ALL SELECT target, 'outgoing' FROM requests WHERE sender = $id`,
  befriend: 'INSERT INTO friends (player, friend, since) VALUES (?, ?, ?)',
  unfriend: 'DELETE FROM friends WHERE (player = $id AND friend = $other) OR (player = $other AND friend = $id)',
  ask: 'INSERT INTO requests (sender, target, at) VALUES (?, ?, ?)',
  unask: 'DELETE FROM requests WHERE (sender = $id AND target = $other) OR (sender = $other AND target = $id)',
  stale: 'DELETE FROM requests WHERE at <= ?',
};

const hashOf = (token) => createHash('sha256').update(token).digest();
const markOf = (course, value) => (course.endless ? -value : value);
const json = (value) => (value === null ? null : JSON.stringify(value));
const parsed = (text) => (text === null ? null : JSON.parse(text));
const pilotOf = ({ look, banner, ...rest }) => ({ ...rest, look: parsed(look), banner: cleanBanner(banner) });
const midnight = (ms) => dayOf(ms) * DAY;

// Players, their sessions, best runs, ratings, ranked races, Lumens and friends, in one SQLite file. Whoever calls has checked
// what goes in.
export class Store {
  #db;
  #sql;
  #now;
  #endless;

  constructor(path, { now = Date.now, endless = ENDLESS } = {}) {
    mkdirSync(dirname(path), { recursive: true });
    this.path = path;
    this.#now = now;
    this.#endless = endless;
    this.#db = new sqlite.DatabaseSync(path);
    try {
      // secure_delete, so that an erased player is not left in the free pages of the file.
      this.#db.exec('PRAGMA busy_timeout = 500; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; PRAGMA trusted_schema = OFF');
      this.#climb();
      this.#sql = Object.fromEntries(Object.entries(SQL).map(([name, text]) => [name, this.#db.prepare(text)]));
    } catch (error) {
      this.#db.close();
      throw error;
    }
  }

  #climb() {
    const { user_version: from } = this.#db.prepare('PRAGMA user_version').get();
    if (from > STEPS.length) throw new Error(`the database is version ${from} and this server knows ${STEPS.length}`);
    for (let v = from; v < STEPS.length; v++) {
      this.#whole(() => {
        this.#db.exec(STEPS[v]);
        MOVES[v + 1]?.(this.#db, this.#now());
        this.#db.exec(`PRAGMA user_version = ${v + 1}`);
      });
    }
  }

  // All of it or nothing.
  #whole(work) {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      this.#db.exec('COMMIT');
      return result;
    } catch (error) {
      if (this.#db.isTransaction !== false) this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  // ---- players ----

  // Finds or makes the player behind a Google number and returns the token of a new session.
  signIn(google) {
    const token = randomBytes(32).toString('base64url');
    this.#whole(() => {
      let id = this.#sql.known.get(google)?.id;
      if (!id) {
        this.#sql.join.run(id = randomBytes(9).toString('base64url'), google, newTag((tag) => this.#sql.tagged.get(tag)), WELCOME, this.#now());
        this.#sql.book.run(id, this.#now(), WELCOME, 'welcome', null);
      }
      this.#sql.open.run(hashOf(token), id, this.#now() + SESSION_MS);
    });
    return token;
  }

  // Whose session this is, or null. `renewed` when it now lasts longer, which it does once a day at most.
  session(token) {
    const hash = hashOf(token), now = this.#now(), found = this.#sql.session.get(hash, now);
    if (!found) return null;
    const renewed = found.until < now + SESSION_MS - DAY;
    if (renewed) this.#sql.extend.run(now + SESSION_MS, hash);
    return { ...this.#player(found.player), renewed };
  }

  // The same, as an id alone and without making it last longer.
  who(token) { return this.#sql.session.get(hashOf(token), this.#now())?.player ?? null; }

  signOut(token) { this.#sql.close.run(hashOf(token)); }

  #player(id) {
    const { name, color, look, settings } = this.#sql.player.get(id);
    return { id, name, color, look: parsed(look), settings: parsed(settings) };
  }

  // Changes only what is given and returns all four as they are now.
  keep(id, changes) {
    return this.#whole(() => {
      const { name, color, look, settings } = { ...this.#player(id), ...changes };
      this.#sql.keep.run({ id, name, color, look: json(look), settings: json(settings) });
      return { name, color, look, settings };
    });
  }

  // A ranked race stays for whoever else flew it, and goes when nobody did. SQLite clears the rows it deletes, but where it
  // once split a page it may have left a copy of one, so the file is written anew. A big one would hold up the races.
  erase(id) {
    this.#whole(() => {
      this.#sql.alone.run({ player: id });
      this.#sql.erase.run(id);
    });
    if (this.#sql.size.get().page_count < SMALL) this.#db.exec('VACUUM');
    this.#db.exec('PRAGMA wal_checkpoint(TRUNCATE)');  // or the journal still holds them
  }

  // ---- runs ----

  // Takes a run if it beats the one on file, and pays for it either way, see `#pay`. Null when a run this good was taken off
  // the board by hand.
  submit(id, course, { value, splits, ghost }) {
    const slot = String(slotOf(course)), mark = markOf(course, value);
    return this.#whole(() => {
      if (this.#sql.barred.get(id, slot, mark)) return null;
      const at = this.#now(), old = this.#sql.run.get(id, slot), better = !old || mark < old.mark, medal = medalFor(course, value);
      if (better) {
        // The times of a chase only served to check it. Nobody races them, and there can be thousands.
        this.#sql.write.run({ player: id, slot, mark, splits: json(course.endless ? [] : splits), at });
        if (!course.endless) this.#sql.draw.run(id, slot, json(ghost));
      }
      const won = medalsUpTo(medal).filter((m) => this.#sql.medal.run(id, slot, m).changes > 0);
      const pay = this.#pay(id, at, [
        { why: 'medal', what: `${medal}:${course.id}`, amount: won.reduce((sum, m) => sum + MEDAL_PAY[m], 0) },
        { why: 'best', what: String(course.id), amount: better ? Math.min(BEST.pay, this.#room(id, at, 'best', BEST.most)) : 0 },
      ]);
      return { better, best: better ? value : Math.abs(old.mark), ...this.#standing(id, slot), pay };
    });
  }

  #standing(player, slot) { return { place: this.#sql.place.get({ player, slot }).n, of: this.#sql.count.get(slot).n }; }

  // Every best run of a player by slot. The ones on routes that were redrawn since are still among them.
  runs(id) {
    return new Map(this.#sql.runs.all(id).map(({ slot, mark, splits, ghost }) => [slot, { best: Math.abs(mark), splits: parsed(splits), ghost: parsed(ghost), ...this.#standing(id, slot) }]));
  }

  // The first hundred, and where `id` is, who may be further down.
  board(course, id) {
    const slot = String(slotOf(course)), mine = this.#sql.run.get(id, slot), { place, of } = mine ? this.#standing(id, slot) : { of: this.#sql.count.get(slot).n };
    const rows = this.#sql.board.all(slot).map(({ mark, look, ...row }, i) => ({ place: i + 1, ...row, look: parsed(look), value: Math.abs(mark) }));
    return { rows, me: mine ? { place, value: Math.abs(mine.mark) } : null, of };
  }

  // Takes one run off a board for good: the same player cannot send one as good again.
  remove(id, course) {
    const slot = String(slotOf(course));
    return this.#whole(() => {
      const run = this.#sql.run.get(id, slot);
      if (!run) return null;
      this.#sql.bar.run(id, slot, run.mark);
      this.#sql.remove.run(id, slot);
      return Math.abs(run.mark);
    });
  }

  // ---- ranked ----

  // A pilot as Ranked shows them, or null when the account is gone.
  card(id) {
    const row = this.#sql.pilot.get(id);
    return row ? { ...pilotOf(row), ...Object.fromEntries(MODES.map((mode) => [mode, this.#rating(id, mode)])) } : null;
  }

  #rating(id, mode) {
    const row = this.#sql.rating.get(id, mode);
    return row ? { ...row, held: row.held === 1 } : fresh();
  }

  // Files a ranked race and moves the ratings, all of it or nothing. Returns what changed by player. The ratings are read
  // again in here, because another race may have moved them since this one began, and the history keeps what really happened
  // to them. Whoever has no account by now is left out.
  settle({ mode, map, score, racers }) {
    return this.#whole(() => {
      const at = this.#now(), people = racers.filter(({ player }) => player && this.#sql.pilot.get(player)), changes = new Map();
      if (!people.length) return changes;
      const field = racers.map(({ player, name, team, place }) => ({ place, team, ...(!player && { name }) }));
      const race = this.#sql.file.run({ mode, map, at, score: json(score), field: json(field) }).lastInsertRowid;
      for (const { player, place, time, delta, won, podium, good, left, xp, coins = 0 } of people) {
        const had = this.#sql.pilot.get(player).xp, before = this.#rating(player, mode), after = advance(before, { delta, won, podium, good, left });
        this.#sql.enter.run({ race, player, place, time, elo: before.elo, delta: after.elo - before.elo, quit: left ? 1 : 0 });
        this.#sql.rate.run({ ...after, player, mode, at, held: Number(after.held) });
        this.#sql.earn.run(xp, player);
        const pay = left ? null : this.#pay(player, at, [{ why: 'ranked', what: String(map), amount: coins }]);
        changes.set(player, { before, after, xp: { before: had, after: had + xp }, pay });
      }
      return changes;
    });
  }

  // The maps of their last ranked races, the newest first.
  flown(id, n = 3) { return this.#sql.flown.all(id, n).map(({ map }) => map); }

  // Their last ranked races, the newest first. The name of somebody whose account is gone is null.
  flights(id, n = 20) {
    return this.#sql.flights.all(id, n).map(({ race, score, field, quit, ...flight }) => {
      const names = new Map(this.#sql.names.all(race).map(({ place, name }) => [place, name]));
      const all = parsed(field).map(({ place, team, name }) => ({ place, name: name ?? names.get(place) ?? null, team, ai: name !== undefined, mine: place === flight.place }));
      return { ...flight, team: all.find(({ mine }) => mine).team, left: quit === 1, score: parsed(score), field: all };
    });
  }

  // The first hundred who are placed, and where `id` is, who may be further down.
  ladder(mode, id) {
    const rows = this.#sql.ladder.all(mode).map((row, i) => ({ place: i + 1, ...pilotOf(row) })), { elo, rank } = this.#rating(id, mode);
    return { rows, me: rank === null ? null : { place: this.#sql.rung.get({ player: id, mode }).n, elo, rank }, of: this.#sql.placed.get(mode).n };
  }

  // Every banner they own, the one everybody has included.
  banners(id) { return bannersOf(this.#sql.banners.all(id).map(({ banner }) => banner)); }

  // For the shop. Returns whether it is new to them.
  grant(id, banner) { return isBanner(banner) && banner !== DEFAULT_BANNER && this.#sql.grant.run(id, banner, this.#now()).changes > 0; }

  // Returns whether they own it. Only then it is hung.
  wear(id, banner) { return this.banners(id).includes(banner) && this.#sql.wear.run(banner, id).changes > 0; }

  // ---- the shop ----

  // The keys of everything somebody has bought, as in src/net/shop.js. What everybody has is not among them.
  owned(id) {
    const banners = this.banners(id).filter((banner) => banner !== DEFAULT_BANNER).map((banner) => `banner:${banner}`);
    return [...banners, ...this.#sql.items.all(id).filter(({ kind, item }) => isThing(kind, item)).map(({ kind, item }) => `${kind}:${item}`)];
  }

  // What somebody has to spend and to wear. `daily`: today's first flight is still to come and will pay. `now` tells the game
  // which day it is, because the offers change with it.
  purse(id) {
    const { coins, banner, flew_on } = this.#sql.purse.get(id), now = this.#now();
    return { coins, owned: this.owned(id), banner: cleanBanner(banner), daily: flew_on < dayOf(now), now };
  }

  // The last things that went in and out, the newest first.
  ledger(id, n = 12) { return this.#sql.entries.all(id, n); }

  // Takes the Lumens for a thing, or for whatever is missing of a set, and hands it over, all of it or nothing. `price` is what
  // the player was shown: if it has gone up since, nothing happens. Returns { got }, or { no } with the reason: 'nothing' has
  // that name, they have it already ('owned'), another 'price', or too few Lumens ('short'). While nobody runs out, the balance
  // and the books stay as they are.
  buy(id, key, price) {
    return this.#whole(() => {
      const at = this.#now(), bill = billFor(key, this.owned(id), dayOf(at));
      if (!bill) return { no: 'nothing' };
      if (!bill.goods.length) return { no: 'owned' };
      if (bill.price > price) return { no: 'price' };
      if (!this.#endless) {
        if (!this.#sql.spend.run({ id, price: bill.price }).changes) return { no: 'short' };
        this.#sql.book.run(id, at, -bill.price, 'buy', key);
      }
      for (const good of bill.goods) if (good.kind === 'banner') this.#sql.grant.run(id, good.id, at); else this.#sql.stock.run(id, good.kind, good.id, at);
      return { got: bill.goods.map((good) => good.key) };
    });
  }

  // Pays for a custom race that somebody flew to its end. Null when the account is gone.
  raced(id, map, coins) {
    return this.#whole(() => {
      const at = this.#now();
      return this.#sql.purse.get(id) ? this.#pay(id, at, [{ why: 'race', what: String(map), amount: Math.min(coins, this.#room(id, at, 'race', RACE.most)) }]) : null;
    });
  }

  // How much more somebody can earn today with something that only pays `most` a day.
  #room(id, at, why, most) { return Math.max(0, most - this.#sql.brought.get(id, midnight(at), why).n); }

  // Pays for a flight and writes it down, with a bonus for the first of the day. Returns what it came to: { earned, parts, coins },
  // where `coins` is everything they have now. A clock that is set back pays for no day twice.
  #pay(id, at, parts) {
    const due = parts.filter(({ amount }) => amount > 0);
    if (this.#sql.today.run({ id, day: dayOf(at) }).changes) due.push({ why: 'daily', what: null, amount: DAILY });
    for (const { why, what, amount } of due) this.#sql.book.run(id, at, amount, why, what);
    const earned = due.reduce((sum, { amount }) => sum + amount, 0);
    if (earned) this.#sql.pay.run(earned, id);
    return { earned, parts: due, coins: this.#sql.purse.get(id).coins };
  }

  // ---- friends ----

  tag(id) { return this.#sql.tag.get(id)?.tag ?? null; }
  whoHas(tag) { return this.#sql.tagged.get(tag)?.id ?? null; }

  // Somebody as their friends see them, or null when the account is gone.
  friend(id) { const row = this.#sql.friend.get(id); return row ? pilotOf(row) : null; }

  // Everybody somebody has to do with: { friends, incoming, outgoing }.
  friends(id) { return Object.fromEntries(['friends', 'incoming', 'outgoing'].map((list) => [list, this.#sql[list].all(id).map(pilotOf)])); }

  // The same as a map from their id to 'friend', 'incoming' or 'outgoing'.
  circle(id) { return new Map(this.#sql.circle.all({ id }).map(({ id: other, as_ }) => [other, as_])); }

  // Pilots by their code or by a part of their name, the closest first. Whoever asks is not among them.
  find(id, words) {
    const plain = words.replace(/[\\%_]/g, '\\$&'), tag = cleanTag(words), exact = isTag(tag) ? this.whoHas(tag) : null;
    const ids = [exact, ...this.#sql.named.all({ id, any: `%${plain}%`, start: `${plain}%` }).map((row) => row.id)];
    return [...new Set(ids)].filter((other) => other && other !== id).slice(0, SEARCH.most).map((other) => this.friend(other));
  }

  // Asks somebody to be friends. If they have asked already, the two are friends at once. Returns { done: 'sent' or 'friends' },
  // or { no } with the reason.
  ask(id, other) {
    return this.#whole(() => {
      if (id === other) return { no: 'self' };
      if (!this.#sql.pilot.get(other)) return { no: 'nobody' };
      const mine = this.circle(id), theirs = this.circle(other), count = (circle, as) => [...circle.values()].filter((v) => v === as).length;
      if (mine.get(other) === 'friend') return { no: 'already' };
      if (mine.get(other) === 'outgoing') return { no: 'asked' };
      const no = this.#crowded(mine, theirs);
      if (no) return { no };
      if (mine.get(other) === 'incoming') return this.#befriend(id, other);
      if (count(mine, 'outgoing') >= MAX_ASKED) return { no: 'many' };
      if (count(theirs, 'incoming') >= MAX_ASKING) return { no: 'busy' };
      this.#sql.ask.run(id, other, this.#now());
      return { done: 'sent' };
    });
  }

  // Says yes to somebody who has asked.
  accept(id, other) {
    return this.#whole(() => {
      const mine = this.circle(id);
      if (mine.get(other) !== 'incoming') return { no: mine.get(other) === 'friend' ? 'already' : 'nothing' };
      const no = this.#crowded(mine, this.circle(other));
      return no ? { no } : this.#befriend(id, other);
    });
  }

  // Says no to somebody who has asked, or takes back one's own request. Returns whether there was one.
  decline(id, other) { return this.#sql.unask.run({ id, other }).changes > 0; }

  // Returns whether they were friends.
  unfriend(id, other) { return this.#sql.unfriend.run({ id, other }).changes > 0; }

  // Both need a free place.
  #crowded(mine, theirs) {
    const full = (circle) => [...circle.values()].filter((v) => v === 'friend').length >= MAX_FRIENDS;
    return full(mine) ? 'full' : full(theirs) ? 'theirs' : null;
  }

  #befriend(id, other) {
    this.#sql.unask.run({ id, other });
    for (const [a, b] of [[id, other], [other, id]]) this.#sql.befriend.run(a, b, this.#now());
    return { done: 'friends' };
  }

  // They were here until now.
  left(id) { this.#sql.seen.run(this.#now(), id); }

  // ---- upkeep ----

  // Returns how many sessions had ended.
  sweep() {
    const old = this.#now() - HISTORY;
    for (const each of ['fade', 'forget', 'stale']) this.#sql[each].run(old);
    return Number(this.#sql.sweep.run(this.#now()).changes);
  }

  // One copy a day, seven in turn. Written aside first, so a copy that breaks off never replaces a good one.
  async copy() {
    if (!sqlite.backup) throw new Error('copies need Node 22.16 or newer');
    const day = Math.floor(this.#now() / DAY), path = `${this.path}.copy${day % COPIES}`;
    try { if (Math.floor(statSync(path).mtimeMs / DAY) === day) return null; } catch { /* the first one */ }
    rmSync(`${path}.new`, { force: true });
    await sqlite.backup(this.#db, `${path}.new`);
    renameSync(`${path}.new`, path);
    return path;
  }

  close() { this.#db.close(); }
}

// By hand: `node server/store.js <file> <course>` shows a board, and with a player's id behind it that run is taken off.
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , path, id, player] = process.argv, course = COURSES[id];
  if (!course || !existsSync(path)) {
    console.error('node server/store.js <soar.db> <course id> [player id]');
    process.exit(1);
  }
  const store = new Store(path);
  if (player) {
    const value = store.remove(player, course);
    console.log(value === null ? 'no such run' : `took ${value} by ${player} off ${course.name}`);
  } else console.table(store.board(course, '').rows.map(({ place, id: player, name, value, at }) => ({ place, player, name, value, at: new Date(at).toISOString() })));
  store.close();
}
