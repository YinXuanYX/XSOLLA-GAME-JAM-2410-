import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flyAll } from '../tools/pilot.mjs';

// Bots with human limits fly every course through the same inputs a player has.
const results = await flyAll({ runs: 6 });

for (const { id, summary } of results) {
  if (id === 4) {
    test('Stormchase rewards skill with distance', () => {
      assert.ok(summary.beginner.distance > 1500, `beginner reached ${summary.beginner.distance} m`);
      assert.ok(summary.good.distance > summary.beginner.distance * 1.5);
    });
    continue;
  }
  test(`course ${id} is clean for an expert and finishable by a beginner`, () => {
    assert.equal(summary.expert.finished, 1);
    assert.equal(summary.expert.falls, 0);
    assert.equal(summary.good.finished, 1);
    assert.equal(summary.casual.finished, 1);
    assert.equal(summary.beginner.finished, 1);
    assert.ok(summary.beginner.falls < 4, `beginner falls ${summary.beginner.falls}`);
  });
}
