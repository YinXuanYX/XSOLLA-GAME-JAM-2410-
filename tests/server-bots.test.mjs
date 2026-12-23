import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fields } from './bot-field.mjs';

const field = await fields([1, 2, 3]);

test('bots wait for the signal and react at different speeds', () => {
  const { moved } = field(1, 'mixed');
  assert.ok(moved.every((ms) => ms > 100), `${moved}`);
  assert.ok(Math.max(...moved) - Math.min(...moved) >= 150, `${moved}`);
});

test('bots hang back for a slow person', () => {
  const alone = field(1, 'mixed', { seed: 4 }).times, slow = field(1, 'mixed', { pace: 32, seed: 4 }).times;
  assert.ok(slow[0] > alone[0] + 8, `alone ${alone}, with a slow person ${slow}`);
});

test('bots pick up relics and use them on the ones ahead', () => {
  const all = [1, 2, 3].flatMap((seed) => field(1, 'hard', { seed }).heard);
  assert.ok(all.filter((m) => m.type === 'used').length > 5);
  const strikes = all.filter((m) => m.type === 'strike');
  assert.ok(strikes.length > 2);
  assert.ok(strikes.every((m) => m.from !== m.to));
});
