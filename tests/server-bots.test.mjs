import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rng } from '../src/core/noise.js';
import { FLAG } from '../src/net/protocol.js';
import { RACE_LIST } from '../src/world/courses.js';
import { Race } from '../server/Race.js';
import { castBots } from '../server/bots.js';
import { Levels } from '../server/levels.js';

const levels = new Levels({ log: () => {} });
await levels.warm();

// A field of bots, and maybe one person who drifts along the course at a steady `pace` in metres a second.
function field(map, skill, { count = 5, pace = null, seed = 1 } = {}) {
  const level = levels.get(map), random = rng(seed), heard = [], person = 1;
  let clock = 0;
  const racers = castBots(skill, count, random).map((character, slot) => ({ id: 240 + slot, slot, character }));
  if (pace) racers.push({ id: person, slot: count, character: null });
  const race = new Race({ level, racers, startAt: 4200, limit: 240000, now: 0, random, emit: (m) => heard.push({ ...m, at: clock }), tell() {} });
  const moved = {}, was = {};
  let leap = 0; // the furthest anyone moved in a twentieth of a second, other than back to a gate after a fall
  while (!race.over && clock < 250000 && !(pace && (clock - 4200) / 1000 * pace > level.track.length)) {
    clock += 50;
    const s = Math.max(0, (clock - 4200) / 1000) * (pace ?? 0);
    if (pace) race.move(person, { id: person, t: clock - 4200, flags: 0, position: level.flown(Math.min(s, level.track.length)).clone(), velocity: { x: 0, y: 0, z: 0 }, yaw: 0, s, flow: 0, left: {}, right: {} }, clock);
    race.step(clock);
    for (const snap of race.snapshots()) {
      const last = was[snap.id], at = snap.position.clone();
      if (last && !last.dead) leap = Math.max(leap, at.distanceTo(last.at));
      was[snap.id] = { at, dead: Boolean(snap.flags & FLAG.dead) };
      if (snap.id !== person && snap.s > 3) moved[snap.id] ??= clock - 4200;
    }
  }
  return { heard, leap, moved: Object.values(moved), times: race.results().filter((r) => r.id !== person).map((r) => r.time) };
}
const middle = (list) => list[Math.floor(list.length / 2)]; // one bot may have a bad day

for (const { id, name } of RACE_LIST) {
  test(`every kind of bot gets round ${name}, and better ones are quicker`, () => {
    const [easy, , hard] = ['easy', 'mixed', 'hard'].map((skill) => {
      const { times, leap } = field(id, skill);
      assert.ok(times.every((t) => t !== null), `${skill}: ${times}`);
      assert.ok(times.at(-1) - times[0] > 1, `a field is spread out, not a train: ${times}`);
      assert.ok(leap < 8, `nobody is moved by anything but flying: ${leap} m in one tick`);
      return times;
    });
    assert.ok(middle(easy) > middle(hard), `easy ${easy}, hard ${hard}`);
  });
}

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
