import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Store } from '../server/store.js';
import { slotOf } from '../src/game/save.js';
import { COURSE_LIST } from '../src/world/courses.js';

const DAY = 86400000, course = COURSE_LIST.find((c) => !c.endless), endless = COURSE_LIST.find((c) => c.endless);
const dirs = [], place = () => { dirs.push(mkdtempSync(join(tmpdir(), 'soar-store-'))); return join(dirs.at(-1), 'deep', 'soar.db'); };
after(() => { for (const dir of dirs) rmSync(dir, { recursive: true, force: true }); });
const run = (value) => ({ value, splits: [1, value], ghost: [1, 2, 3] });
const join1 = (store, number) => store.session(store.signIn(number)).id;

test('everything is still there after a restart', () => {
  const file = place(), store = new Store(file), token = store.signIn('1'), { id } = store.session(token);
  store.keep(id, { name: 'Ann', color: 2, look: { skin: 'frost' }, settings: { fov: 80 } });
  store.submit(id, course, run(60));
  store.close();
  const again = new Store(file);
  assert.deepEqual(again.session(token), { id, name: 'Ann', color: 2, look: { skin: 'frost' }, settings: { fov: 80 }, renewed: false });
  assert.deepEqual(again.runs(id).get(String(slotOf(course))), { best: 60, splits: [1, 60], ghost: [1, 2, 3], place: 1, of: 1 });
  again.close();
});

test('a database of a newer version is left alone', () => {
  const file = place();
  new Store(file).close();
  const db = new DatabaseSync(file);
  db.exec('PRAGMA user_version = 99');
  db.close();
  assert.throws(() => new Store(file), /version 99/);
});

test('a token is not in the database, only its hash', () => {
  const file = place(), store = new Store(file), token = store.signIn('1');
  store.close();
  assert.ok(!readFileSync(file).includes(token));
});

test('one copy a day, seven in turn, and a copy can take the place of the database', async () => {
  const file = place(), clock = { now: Date.now() }, store = new Store(file, { now: () => clock.now }), copies = () => readdirSync(join(file, '..')).filter((f) => f.includes('.copy')).sort();
  const id = join1(store, '1');
  store.keep(id, { name: 'Ann' });
  writeFileSync(`${file}.copy${Math.floor(clock.now / DAY) % 7}.new`, 'half a copy from before the power went');
  const first = await store.copy();
  assert.ok(existsSync(first));
  assert.equal(await store.copy(), null, 'once a day');
  for (let day = 1; day < 10; day++) {
    clock.now += DAY;
    const made = await store.copy();
    assert.ok(made, `day ${day}`);
    utimesSync(made, clock.now / 1000, clock.now / 1000);   // the clock of the files is the real one
  }
  assert.deepEqual(copies(), Array.from({ length: 7 }, (_, i) => `soar.db.copy${i}`));
  store.keep(id, { name: 'Oops' });
  const copy = `${file}.copy${Math.floor(clock.now / DAY) % 7}`;
  store.close();
  copyFileSync(copy, file);
  const again = new Store(file);
  assert.equal(again.board(course, id).of, 0);
  assert.equal(again.keep(id, {}).name, 'Ann');
  again.close();
});

test('an account that was deleted is out of every copy a week later', async () => {
  const file = place(), clock = { now: Date.now() }, store = new Store(file, { now: () => clock.now }), id = join1(store, '555444333222111');
  const held = () => readdirSync(join(file, '..')).filter((f) => readFileSync(join(file, '..', f)).includes('555444333222111')).length;
  const nextDay = async () => { clock.now += DAY; const made = await store.copy(); utimesSync(made, clock.now / 1000, clock.now / 1000); };
  for (let day = 0; day < 8; day++) await nextDay();
  assert.ok(held() >= 7);
  store.erase(id);
  assert.equal(held(), 7, 'the copies still have it');
  for (let day = 0; day < 7; day++) await nextDay();
  assert.equal(held(), 0);
  store.close();
});

test('one command shows a board and takes a run off it, while the server runs', () => {
  const file = place(), store = new Store(file), ann = join1(store, '1'), ben = join1(store, '2');
  store.keep(ann, { name: 'Ann' });
  for (const [id, value] of [[ann, 40], [ben, 50]]) store.submit(id, course, run(value));
  store.submit(ann, endless, { value: 900, splits: [], ghost: null });
  const tool = (...args) => execFileSync(process.execPath, ['--no-warnings', fileURLToPath(new URL('../server/store.js', import.meta.url)), file, ...args.map(String)], { encoding: 'utf8' });
  assert.match(tool(course.id), new RegExp(`${ann}.*Ann.*40`));
  assert.match(tool(course.id, ann), /^took 40 by .+ off /);
  assert.match(tool(course.id, ann), /^no such run/);

  assert.deepEqual(store.board(course, ann), { rows: store.board(course, ben).rows, me: null, of: 1 });
  assert.equal(store.runs(ann).size, 1, 'only that one run');
  assert.equal(store.submit(ann, course, run(40)), null, 'their browser cannot put it back');
  assert.equal(store.submit(ann, course, run(39)), null, 'nor a better one');
  assert.equal(store.submit(ann, course, run(55)).best, 55, 'but an honest one is welcome');
  assert.throws(() => execFileSync(process.execPath, [fileURLToPath(new URL('../server/store.js', import.meta.url)), join(file, 'nowhere'), '1'], { stdio: 'pipe' }));
  store.close();
});
