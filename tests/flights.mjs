// Flights as the game records them, for the tests of the referee and the accounts.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { FLIGHT } from '../src/core/constants.js';
import { rng } from '../src/core/noise.js';
import { Pilot } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import { Recorder } from '../src/game/save.js';
import { Racer } from '../src/race/Racer.js';
import { chaseOf } from '../src/world/chase/index.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../server/levels.js';

// Flies one course alone, the way main.js does it, and returns what the page would send.
// `meddle(run, input)` may change what the bot does, once a step.
export function fly(level, { skill = 1, seed = 5, meddle } = {}) {
  const run = level.course.race ? new Racer(level, { solo: true }) : new Run(level);
  // Forced resets can add several minutes on the longer courses.
  const pilot = new Pilot(run, { skill, seed }), recorder = new Recorder();
  const limit = level.endless ? 320 : Math.max(240, 3 * level.course.medals.bronze);
  while (run.time < limit && run.clock < limit + 30 && run.state !== 'finished' && run.state !== 'over') {
    const input = pilot.step(FLIGHT.STEP);
    meddle?.(run, input);
    run.step(FLIGHT.STEP, input);
    if (run.state === 'running') recorder.sample(run.time, run.flight.position);
    run.drain();
  }
  const done = run.state === (level.endless ? 'over' : 'finished');
  return { ...(level.endless && { seed: level.seed }), done, skill, falls: run.falls, value: level.endless ? Math.round(run.farthest) : run.time, splits: run.splits.slice(), ghost: recorder.data.slice() };
}

// Four skills on one course among all its scenery, once left alone and once sent back to the last gate now and then.
async function flyCourse(id) {
  const bakes = await readBakes(), level = COURSES[id].endless ? chaseOf(20261224, bakes) : new Level(COURSES[id], bakes[id]);
  return [1, 0.7, 0.4, 0.1].flatMap((skill, i) => {
    const random = rng(i + 3), often = i % 2 ? 0.004 : 0.0008;
    return [undefined, (run) => { if (random() < often) run.reset(); }].map((meddle) => fly(level, { skill, seed: i * 97 + 5, meddle }));
  });
}

// The same on a thread of its own, so that ten courses take as long as one.
export const flights = (id) => new Promise((done, fail) => { new Worker(new URL(import.meta.url), { workerData: { fly: id } }).once('message', done).once('error', fail); });
if (!isMainThread && workerData?.fly) parentPort.postMessage(await flyCourse(workerData.fly));
