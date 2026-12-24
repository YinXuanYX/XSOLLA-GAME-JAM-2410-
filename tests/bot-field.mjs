import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rng } from '../src/core/noise.js';
import { FLIGHT } from '../src/core/constants.js';
import { FLAG } from '../src/net/protocol.js';
import { RACE_LIST } from '../src/world/courses.js';
import { Race } from '../server/Race.js';
import { castBots } from '../server/bots.js';
import { Levels } from '../server/levels.js';

// Shared by the bot tests. Each file builds only the maps it flies, so they can run side by side.
export async function fields(ids) {
  const courses = RACE_LIST.filter((c) => ids.includes(c.id)), levels = new Levels({ courses, log: () => {} });
  await levels.warm();

  // A field of bots, and maybe one person who drifts along the course at a steady `pace` in metres a second.
  function field(map, skill, { count = 5, pace = null, seed = 1 } = {}) {
    const level = levels.get(map), random = rng(seed), heard = [], person = 1;
    let clock = 0;
    const racers = castBots(skill, count, random).map((character, slot) => ({ id: 240 + slot, slot, character }));
    if (pace) racers.push({ id: person, slot: count, character: null });
    const race = new Race({ level, racers, startAt: 4200, limit: 240000, now: 0, random, emit: (m) => heard.push({ ...m, at: clock }), tell() {} });
    const moved = {}, was = {};
    let leap = 0; // largest ordinary flight step in 50 ms, excluding respawns and measured recoil
    while (!race.over && clock < 250000 && !(pace && (clock - 4200) / 1000 * pace > level.track.length)) {
      clock += 50;
      const s = Math.max(0, (clock - 4200) / 1000) * (pace ?? 0);
      if (pace) race.move(person, { id: person, t: clock - 4200, flags: 0, position: level.flown(Math.min(s, level.track.length)).clone(), velocity: { x: 0, y: 0, z: 0 }, yaw: 0, s, flow: 0, left: {}, right: {} }, clock);
      race.step(clock);
      for (const snap of race.snapshots()) {
        const last = was[snap.id], at = snap.position.clone();
        const speed = Math.hypot(snap.velocity.x, snap.velocity.y, snap.velocity.z);
        if (last && !last.dead) {
          const travel = at.distanceTo(last.at), clash = race.entries.get(snap.id).bot?.racer.clash;
          if (clash?.hit && Math.max(speed, last.speed) > 130) {
            // The pressure wave can briefly exceed the normal flight cap.
            // The radial impulse adds to the racer's incoming velocity.
            const bound = Math.min(Math.max(speed, last.speed), clash.plan.recoilSpeed + FLIGHT.HARD_CAP);
            const elapsed = (snap.t - last.t) / 1000;
            assert.ok(travel <= bound * elapsed + 1, `recoil moved ${travel} m at ${bound} m/s`);
          } else leap = Math.max(leap, travel);
        }
        was[snap.id] = { at, speed, t: snap.t, dead: Boolean(snap.flags & FLAG.dead) };
        if (snap.id !== person && snap.s > 3) moved[snap.id] ??= clock - 4200;
      }
    }
    return { heard, leap, moved: Object.values(moved), times: race.results().filter((r) => r.id !== person).map((r) => r.time) };
  }

  const middle = (list) => list[Math.floor(list.length / 2)]; // one bot may have a bad day
  
  for (const { id, name } of courses) {
    test(`every kind of bot gets round ${name}, and better ones are quicker`, () => {
      const [easy, , hard] = ['easy', 'mixed', 'hard'].map((skill) => {
        const { times, leap } = field(id, skill);
        assert.ok(times.every((t) => t !== null), `${skill}: ${times}`);
        assert.ok(times.at(-1) - times[0] > 1, `a field is spread out, not a train: ${times}`);
        assert.ok(leap < (levels.get(id).course.currents?.some((c) => c.wild) ? 10 : 8), `nobody is moved by anything but flying: ${leap} m in one tick`);
        return times;
      });
      assert.ok(middle(easy) > middle(hard), `easy ${easy}, hard ${hard}`);
    });
  }

  return field;
}
