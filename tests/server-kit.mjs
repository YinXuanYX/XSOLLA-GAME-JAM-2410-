// A room with a hand-turned clock, for the server tests. No sockets, no waiting.
import { rng } from '../src/core/noise.js';
import { MOTION, packMotion } from '../src/net/protocol.js';
import { Level } from '../src/world/level.js';
import { Room } from '../server/Room.js';

const course = {
  id: 5, name: 'Test', biome: 'dawn', endless: false, props: [['plateau', 0, 0, -4.4]], relics: [250],
  path: [[0, 3, 0], [0, 10, -100], [0, 10, -200], [0, 10, -300], [0, 10, -400], [0, 10, -500], [0, 10, -600]],
  lanterns: [60, 130, 200, 270, 340, 410, 480].map((s, i) => ({ s, side: i % 2 ? 'right' : 'left' })),
  gates: [{ s: 170 }, { s: 420 }, { s: -14, finish: true, radius: 20 }],
};
export const level = new Level(course);
export const levels = { maps: [5, 6, 7], get: () => level, warm() {} };

export function table({ open = true, seed = 1, bots, people = [1], maps = levels } = {}) {
  let clock = 1e6;
  const inbox = new Map();
  const room = new Room({
    code: 'TEST', open, levels: maps, now: () => clock, random: rng(seed),
    send: (ids, message) => { for (const id of ids) (inbox.get(id) ?? inbox.set(id, []).get(id)).push(structuredClone(message)); },
  });
  const t = {
    room,
    get now() { return clock; },
    get state() { return room.state(); },
    get flown() { return (clock - room.startAt) / 1000; },   // seconds since the signal
    player: (id) => room.state().players.find((p) => p.id === id),
    botIds: () => room.state().players.filter((p) => p.bot).map((p) => p.id),
    join: (id) => room.join(id, { name: `P${id}`, color: id % 8 }),
    say: (id, type, fields = {}) => room.message(id, { type, ...fields }),
    heard: (id, type) => (inbox.get(id) ?? []).filter((m) => m.type === type),
    motion: (id) => (inbox.get(id) ?? []).filter((m) => m instanceof ArrayBuffer),
    pass(ms) { for (const end = clock + ms; clock < end;) { clock += Math.min(50, end - clock); room.tick(); } },
    // Runs until the phase begins and returns how long that took.
    until(phase, limit = 400000) {
      const from = clock;
      while (room.phase !== phase) {
        if (clock - from > limit) throw new Error(`still in ${room.phase} after ${limit} ms`);
        t.pass(50);
      }
      return clock - from;
    },
    loadAll() { t.until('load'); for (const p of room.people) t.say(p.id, 'loaded', { round: room.round }); },
    race() { t.loadAll(); t.until('race'); },
    // Puts a racer at `s` metres along the straight test course, `x` metres to the side.
    at: (id, s, x = 0, over = {}) => room.motion(id, packMotion(MOTION.up, [{
      id, t: clock - room.startAt, flags: 0, position: { x, y: 10, z: -s }, velocity: { x: 0, y: 0, z: 0 }, yaw: 0, s, flow: 0, left: { x: 0, y: 0, z: 0 }, right: { x: 0, y: 0, z: 0 }, ...over,
    }])),
    // Every gate, then the line at `time` seconds. The clock has to be there already.
    home(id, time = t.flown) {
      t.at(id, level.track.length - 14);
      t.say(id, 'gate', { index: 0, t: time * 0.3 });
      t.say(id, 'gate', { index: 1, t: time * 0.7 });
      t.say(id, 'finish', { t: time });
    },
  };
  for (const id of people) t.join(id);
  if (bots) t.say(people[0], 'option', { bots });
  return t;
}
