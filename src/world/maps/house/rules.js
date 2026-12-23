import { Vector3 } from 'three';
import { SIDES } from '../../../core/flight.js';
import { roll } from './marbles.js';

// What only this house has: strings to ride. A lantern that hangs on a string runs along it as soon as somebody hooks it,
// faster than anyone can fly, and takes them with it for as long as they hold on. Lanterns are shared by the whole room, so
// where one is on its string belongs to the racer who holds it.
const RIDE = { speed: 97, start: 58, gain: 90, over: 22, warm: 1.1, least: 0.9, push: 9, flow: 0.18 };
const _a = new Vector3(), _b = new Vector3();

// A string hangs from a to b with some slack. Measured once, then a place on it is a lookup.
export function hang(a, b, sag, n = 48) {
  const points = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return new Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * sag * t * (1 - t), a[2] + (b[2] - a[2]) * t); }), far = [0];
  for (let i = 1; i <= n; i++) far.push(far[i - 1] + points[i].distanceTo(points[i - 1]));
  return {
    points, length: far[n],
    at(d, out) { let i = 0; while (i < n - 1 && far[i + 1] < d) i++; return out.lerpVectors(points[i], points[i + 1], Math.min(1, Math.max(0, (d - far[i]) / (far[i + 1] - far[i])))); },
  };
}

const lines = new WeakMap();
// The course says where a string is tied: `from`, `to`, how far it sags, `along` which its lantern hangs on a cord `drop` long.
export const lineOf = (string) => { if (!lines.has(string)) lines.set(string, hang(string.from, string.to, string.sag)); return lines.get(string); };
const stringOf = (racer, lantern) => racer.level.course.strings.find((s) => Math.abs(s.s - lantern.s) < 1);

const skillOf = (pilot) => 1 - pilot.error / 0.055;
const luck = (run, lantern) => { const x = Math.sin((Math.round(lantern.s) + 1) * 12.9898 + ((run.slot ?? 0) + 1) * 78.233) * 43758.5453; return x - Math.floor(x); };

export const rules = {
  restart(racer) { racer.zip = null; },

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
      flight.boost(_b.sub(_a).normalize(), RIDE.push, RIDE.over);
      racer.gain(RIDE.flow);
      racer.emit('fling', { side: zip.side, far: zip.time * RIDE.speed });
    }
    racer.zip = null;
  },
};
