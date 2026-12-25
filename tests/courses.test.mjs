import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flyAll } from '../tools/pilot.mjs';

// Bots with human limits fly every course through the same inputs a player has.
const results = await flyAll({ runs: 6 });

for (const { id, summary } of results) {
  if (id === 4) {
    // They are only watched for seven minutes. Whoever flies well is still ahead of the storm by then.
    test('Stormchase goes on for whoever flies well', () => {
      assert.ok(summary.beginner.distance > 2500, `beginner reached ${summary.beginner.distance} m`);
      assert.ok(summary.good.distance > 32000, `good ones reached ${summary.good.distance} m`);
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
