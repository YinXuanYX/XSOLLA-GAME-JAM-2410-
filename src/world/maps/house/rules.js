import { Vector3 } from 'three';
import { SIDES } from '../../../core/flight.js';
import { roll } from './marbles.js';
import { WATER, depthAt } from './garden/plan.js';
import { lineOf } from './strings.js';

// What only this house has: strings to ride. A lantern that hangs on a string runs along it as soon as somebody hooks it,
// faster than anyone can fly, and takes them with it for as long as they hold on. Lanterns are shared by the whole room, so
// where one is on its string belongs to the racer who holds it.
const RIDE = { speed: 97, start: 58, gain: 90, over: 22, warm: 1.1, least: 0.9, push: 9, flow: 0.18 };
// Flat stones skip over a pond, and so does somebody two centimetres tall. Whoever comes down on it at speed is thrown up
// again and keeps their pace.
const SKIP = { least: 30, fall: 4, up: 10, keep: 0.40, most: 26, deep: 4, flow: 0.05, again: 2.5 };
const _a = new Vector3(), _b = new Vector3();

function skip(racer, dt) {
  const { flight: { position: p, velocity: v } } = racer;
  if (p.y > WATER + 6 || v.y > -SKIP.fall || p.y + v.y * dt * 2 > WATER + 1.3 || Math.hypot(v.x, v.z) < SKIP.least || depthAt(p.x, p.z) < SKIP.deep) return;
  const fall = -v.y; v.y = Math.min(SKIP.most, SKIP.up + fall * SKIP.keep);
  racer.skips = racer.clock - racer.skipped < SKIP.again ? racer.skips + 1 : 0; racer.skipped = racer.clock;
  racer.gain(SKIP.flow); racer.emit('pad', { index: -1, pad: { kind: 'pond', note: racer.skips }, fall });
}

const stringOf = (racer, lantern) => racer.level.course.strings.find((s) => Math.abs(s.s - lantern.s) < 1);

const skillOf = (pilot) => 1 - pilot.error / 0.055;
const luck = (run, lantern) => { const x = Math.sin((Math.round(lantern.s) + 1) * 12.9898 + ((run.slot ?? 0) + 1) * 78.233) * 43758.5453; return x - Math.floor(x); };

export const rules = {
  restart(racer) { racer.zip = null; racer.skips = 0; racer.skipped = -9; },

  // Bots: the better ones take every string and hold on to its end. The others leave one out now and then, or lose their grip.
  // While the line of the course is being recorded nobody rides, so rings and motes lie on the way everyone knows.
  // Each string hangs beside a plain lantern, so it is one or the other.
  skips(lantern, pilot) {
    const { run } = pilot, string = run.level.course.strings.find((s) => Math.abs(s.s - lantern.s) < 16);
    if (!string) return false;
    const wants = run.level.line && !run.zip && luck(run, string) < 0.35 + skillOf(pilot), hung = stringOf(run, lantern);
    return hung ? !wants : Boolean(wants);
  },
  grips(lantern, pilot) { const { zip } = pilot.run; return zip?.lantern === lantern && zip.time < 1 + (luck(pilot.run, lantern) + skillOf(pilot)) * 4; },

  move(ride, time, level) { if (ride.plan.kind !== 'marble') return false; roll(ride, time, level.track); return true; },

  step(racer, dt) {
    const { flight } = racer;
    skip(racer, dt);
    if (!racer.zip) for (const side of SIDES) {
      const h = flight.hooks[side], string = h.active && h.lantern && stringOf(racer, h.lantern);
      if (!string) continue;
      racer.zip = { side, string, lantern: h.lantern, at: string.along, pace: Math.max(RIDE.start, flight.speed), time: 0 };
      racer.emit('zip', { side });
      break;
    }
    const { zip } = racer;
    if (!zip) return;
    const h = flight.hooks[zip.side], line = lineOf(zip.string);
    zip.time += dt;
    zip.pace = Math.min(RIDE.speed, zip.pace + RIDE.gain * dt);
    zip.at += zip.pace * dt;
    const held = h.active && h.lantern === zip.lantern, end = zip.at >= line.length, warm = Math.min(1, zip.time / RIDE.warm);
    if (held && !end) {
      line.at(zip.at, h.anchor).y -= zip.string.drop;
      // It takes a moment to get going, so a short pull on a string is worth no more than any other lantern.
      flight.overdrive = Math.max(flight.overdrive, RIDE.over * warm * warm);
      return;
    }
    // Let go, or at the end of the string: it throws you on.
    if (held) { racer.used.set(h.lantern, racer.clock); flight.release(zip.side); racer.emit('release', { side: zip.side, speed: flight.speed }); }
    if (zip.time > RIDE.least) {
      line.at(zip.at - 4, _a); line.at(zip.at, _b);
      // On along the way, so that nobody ends up in the wall the string is tied to.
      flight.boost(_b.sub(_a).normalize().multiplyScalar(0.4).add(racer.level.track.tangent(racer.s + 30, _a)).normalize(), RIDE.push, RIDE.over);
      racer.gain(RIDE.flow);
      racer.emit('fling', { side: zip.side, far: zip.time * RIDE.speed });
    }
    racer.zip = null;
  },
};
