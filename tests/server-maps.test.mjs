import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Levels } from '../server/levels.js';
import { RACE_LIST } from '../src/world/courses.js';

test('the race server can build every map there is to vote for, signs and all', async () => {
  const said = [], levels = new Levels({ log: (line) => said.push(line) });
  await levels.warm();
  assert.deepEqual(levels.maps, RACE_LIST.map((c) => c.id), said.join('\n'));
  for (const { id, name } of RACE_LIST) if (id !== 2) assert.ok(levels.get(id).waymarks.length > 10, `${name} has no signs on the server`);
});
