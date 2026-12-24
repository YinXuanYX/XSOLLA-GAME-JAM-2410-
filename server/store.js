import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import * as sqlite from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { slotOf } from '../src/game/save.js';
import { COURSES } from '../src/world/courses.js';
import { SESSION_MS } from './limits.js';

const DAY = 86400000;
const COPIES = 7;
const ROWS = 100;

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
`];

const AHEAD = '(mark, at, player) < (SELECT mark, at, player FROM runs WHERE player = $player AND slot = $slot)';
const SQL = {
  known: 'SELECT id FROM players WHERE google = ?',
  join: 'INSERT INTO players (id, google) VALUES (?, ?)',
  player: 'SELECT id, name, color, look, settings FROM players WHERE id = ?',
  keep: 'UPDATE players SET name = $name, color = $color, look = $look, settings = $settings WHERE id = $id',
  erase: 'DELETE FROM players WHERE id = ?',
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
};

const hashOf = (token) => createHash('sha256').update(token).digest();
const markOf = (course, value) => (course.endless ? -value : value);
const json = (value) => (value === null ? null : JSON.stringify(value));
const parsed = (text) => (text === null ? null : JSON.parse(text));

// Players, their sessions and their best runs, in one SQLite file. Whoever calls has checked what goes in.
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

  erase(id) {
    this.#sql.erase.run(id);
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
        this.#sql.write.run({ player: id, slot, mark, splits: json(splits), at: this.#now() });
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

  // ---- upkeep ----

  sweep() { return Number(this.#sql.sweep.run(this.#now()).changes); }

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
