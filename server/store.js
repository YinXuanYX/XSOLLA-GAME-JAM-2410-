import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import * as sqlite from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { slotOf } from '../src/game/save.js';
import { DEFAULT_BANNER, bannersOf, cleanBanner, isBanner } from '../src/net/banners.js';
import { MODES, advance, fresh } from '../src/net/ranked.js';
import { COURSES } from '../src/world/courses.js';
import { SESSION_MS } from './limits.js';

const DAY = 86400000;
const COPIES = 7;
const ROWS = 100;
const HISTORY = 180 * DAY;   // how long a ranked race is remembered. What it did to a rating stays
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
`];

const AHEAD = '(mark, at, player) < (SELECT mark, at, player FROM runs WHERE player = $player AND slot = $slot)';
const ABOVE = '(-elo, updated_at, player) < (SELECT -elo, updated_at, player FROM ratings WHERE player = $player AND mode = $mode)';
const SQL = {
  known: 'SELECT id FROM players WHERE google = ?',
  join: 'INSERT INTO players (id, google) VALUES (?, ?)',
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
};

const hashOf = (token) => createHash('sha256').update(token).digest();
const markOf = (course, value) => (course.endless ? -value : value);
const json = (value) => (value === null ? null : JSON.stringify(value));
const parsed = (text) => (text === null ? null : JSON.parse(text));
const pilotOf = ({ look, banner, ...rest }) => ({ ...rest, look: parsed(look), banner: cleanBanner(banner) });

// Players, their sessions, best runs, ratings and ranked races, in one SQLite file. Whoever calls has checked what goes in.
export class Store {
  #db;
  #sql;
  #now;

  constructor(path, { now = Date.now } = {}) {
    mkdirSync(dirname(path), { recursive: true });
    this.path = path;
    this.#now = now;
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
    for (let v = from; v < STEPS.length; v++) this.#whole(() => this.#db.exec(`${STEPS[v]}; PRAGMA user_version = ${v + 1}`));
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
      if (!id) this.#sql.join.run(id = randomBytes(9).toString('base64url'), google);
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

  // Takes a run if it beats the one on file. Null when a run this good was taken off the board by hand.
  submit(id, course, { value, splits, ghost }) {
    const slot = String(slotOf(course)), mark = markOf(course, value);
    return this.#whole(() => {
      if (this.#sql.barred.get(id, slot, mark)) return null;
      const old = this.#sql.run.get(id, slot), better = !old || mark < old.mark;
      if (better) {
        // The times of a chase only served to check it. Nobody races them, and there can be thousands.
        this.#sql.write.run({ player: id, slot, mark, splits: json(course.endless ? [] : splits), at: this.#now() });
        if (!course.endless) this.#sql.draw.run(id, slot, json(ghost));
      }
      return { better, best: better ? value : Math.abs(old.mark), ...this.#standing(id, slot) };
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
      for (const { player, place, time, delta, won, podium, good, left, xp } of people) {
        const had = this.#sql.pilot.get(player).xp, before = this.#rating(player, mode), after = advance(before, { delta, won, podium, good, left });
        this.#sql.enter.run({ race, player, place, time, elo: before.elo, delta: after.elo - before.elo, quit: left ? 1 : 0 });
        this.#sql.rate.run({ ...after, player, mode, at, held: Number(after.held) });
        this.#sql.earn.run(xp, player);
        changes.set(player, { before, after, xp: { before: had, after: had + xp } });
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

  // ---- upkeep ----

  // Returns how many sessions had ended.
  sweep() {
    this.#sql.fade.run(this.#now() - HISTORY);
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
