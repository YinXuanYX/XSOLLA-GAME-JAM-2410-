import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { Checker } from '../server/Checker.js';
import { judge, levelOf } from '../server/referee.js';
import { flights } from './flights.mjs';

const checker = new Checker(), chases = await flights(4), islands = await flights(1);
after(() => checker.close());

test('the thread judges like the referee', async () => {
  for (const [id, list] of [[1, islands], [4, chases]]) for (const flight of list.slice(0, 2)) {
    const { value, splits, ghost, seed } = flight, tampered = { value: value * (id === 4 ? 2 : 0.8), splits, ghost, seed };
    assert.equal(await checker.check(id, { value, splits, ghost, seed }), null);
    assert.equal(await checker.check(id, tampered), judge(await levelOf(id, seed), tampered));
  }
});

test('checking chases leaves the races their time', async () => {
  const [{ value, splits, ghost, seed }] = chases, before = performance.eventLoopUtilization();
  const all = await Promise.all(Array.from({ length: 8 }, (_, i) => checker.check(4, { value, splits, ghost, seed: seed + (i ? i : 0) })));
  assert.equal(all[0], null);
  assert.ok(all.slice(1).every(Boolean), 'the same flight on another chase is refused');
  const { utilization } = performance.eventLoopUtilization(before);
  assert.ok(utilization < 0.4, `the thread of the races was busy ${Math.round(utilization * 100)}% of the time`);
});

test('a flight that breaks the referee, or a thread that dies, is heard of, and the next flight is checked', async () => {
  const [{ value, splits, ghost }] = islands, fine = { value, splits, ghost };
  await assert.rejects(checker.check(999, fine));
  assert.equal(await checker.check(1, fine), null);
  const lost = assert.rejects(checker.check(4, { ...fine, seed: 1 }), /gone/);
  await checker.close();
  await lost;
  assert.equal(await checker.check(1, fine), null);
});
