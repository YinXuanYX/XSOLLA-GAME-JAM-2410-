import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Run } from '../src/game/run.js';
import { Level } from '../src/world/level.js';
import { COURSES, RACE_LIST } from '../src/world/courses.js';
import { readBakes } from '../tools/bakes.mjs';

const course = COURSES[10], level = new Level(course, readBakes()[10]);
const finish = level.gates.at(-1);

test('Atlantis descends through the pits and caves and breaks the surface once before the finish', () => {
  assert.ok(RACE_LIST.includes(course));
  assert.ok(level.spawn.y < course.waterline);
  assert.ok(level.flown(1180).y < level.spawn.y - 90);
  assert.ok(level.flown(1800).y < level.flown(1180).y);
  const dry = level.line.findIndex(p => p.y > course.waterline);
  assert.ok(level.lineS[dry] > 2900 && level.lineS[dry] < 3100);
  assert.ok(level.line.slice(dry).every(p => p.y > course.waterline));
  assert.ok(finish.finish && finish.position.y - finish.radius > course.waterline);
});

test('going under the finish returns the racer to the last checkpoint', () => {
  const run = new Run(level);
  run.s = finish.s;
  run.nextGate = level.gates.length - 1;
  run.checkpoint = run.nextGate - 1;
  run.flight.reset(finish.position.clone().setY(course.waterline - 2).addScaledVector(finish.normal, 5), new Vector3());
  run.step(FLIGHT.STEP, { yaw: 0, moveX: 0, moveZ: 0, eye: new Vector3(), aim: new Vector3(0,0,-1) });
  assert.equal(run.state, 'dead');
  run.respawn();
  assert.ok(run.flight.position.y > course.waterline);
  assert.equal(run.nextGate, level.gates.length - 1);
});
