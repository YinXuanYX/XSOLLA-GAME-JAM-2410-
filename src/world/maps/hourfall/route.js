import { Track } from '../../track.js';

// The racing line, drawn like a turtle would: go straight, go round something, go down. Every circle a swing whirls
// you round is part of the line, so the two can never disagree. Headings are in degrees, 0 is -Z, more is to the left.
const RAD = Math.PI / 180;

class Turtle {
  constructor(x, y, z) { Object.assign(this, { x, y, z, heading: 0, points: [[x, y, z]], marks: {}, circles: [] }); }

  push() { this.points.push([this.x, this.y, this.z]); return this; }
  mark(name) { this.marks[name] = { at: [this.x, this.y, this.z], n: this.points.length - 1, heading: this.heading }; return this; }

  // `sway` bows the way out to the left and back, for a straight that is not a corridor.
  go(length, climb = 0, { sway = 0 } = {}) {
    const n = Math.max(1, Math.round(length / 90)), { x, y, z } = this, s = Math.sin(this.heading * RAD), c = Math.cos(this.heading * RAD);
    for (let i = 1; i <= n; i++) {
      const t = i / n, off = sway * Math.sin(t * Math.PI) ** 2;
      this.x = x - s * length * t - c * off;
      this.z = z - c * length * t + s * off;
      this.y = y + climb * (t * t * (3 - 2 * t));
      this.push();
    }
    return this;
  }

  // Round a circle on the left (turn 1) or right (-1). `end` is the radius it winds in to.
  round(turn, radius, degrees, climb = 0, { end = radius, ease = 0.12, name = null, step = 15 } = {}) {
    const h = this.heading * RAD, cx = this.x - Math.cos(h) * radius * turn, cz = this.z + Math.sin(h) * radius * turn, y = this.y;
    const n = Math.ceil(degrees / step), from = this.points.length - 1;
    // Climbs start and end gently and are even in between.
    const rise = (t) => { const a = ease, k = 1 / (1 - a); return t < a ? k * t * t / (2 * a) : t > 1 - a ? 1 - k * (1 - t) ** 2 / (2 * a) : k * (t - a / 2); };
    for (let i = 1; i <= n; i++) {
      const t = i / n, now = this.heading + turn * degrees * t, r = radius + (end - radius) * t;
      this.x = cx + Math.cos(now * RAD) * r * turn;
      this.z = cz - Math.sin(now * RAD) * r * turn;
      this.y = y + climb * (ease ? rise(t) : t);
      this.push();
    }
    this.heading += turn * degrees;
    if (name) this.circles.push({ name, turn, radius, end, center: [cx, y + climb / 2, cz], from, to: this.points.length - 1 });
    this.axis = [cx, cz];
    return this;
  }

  // Over the edge: a quarter of an upright circle, from level to straight down.
  tip(radius) {
    const { x, y, z } = this, s = Math.sin(this.heading * RAD), c = Math.cos(this.heading * RAD);
    for (let i = 1; i <= 6; i++) {
      const a = (i / 6) * 90 * RAD, along = Math.sin(a) * radius;
      Object.assign(this, { x: x - s * along, z: z - c * along, y: y - (1 - Math.cos(a)) * radius }).push();
    }
    return this;
  }

  // Climbs round a centre on the right, `keys` of { turns, r, rise }, each reached smoothly from the one before.
  wind(cx, cz, keys, step = 20) {
    let a = Math.atan2(this.x - cx, this.z - cz), r = Math.hypot(this.x - cx, this.z - cz);
    for (const { turns, r: to, rise } of keys) {
      const n = Math.max(2, Math.round((turns * 360) / step)), { y } = this;
      for (let i = 1; i <= n; i++) {
        const t = i / n, now = a - turns * Math.PI * 2 * t, k = r + (to - r) * t * t * (3 - 2 * t);
        Object.assign(this, { x: cx + Math.sin(now) * k, z: cz + Math.cos(now) * k, y: y + rise * t }).push();
      }
      a -= turns * Math.PI * 2;
      r = to;
      this.heading -= turns * 360;
    }
    this.axis = [cx, cz];
    return this;
  }

  // Straight down round a small spiral, so there is always a side to look at.
  drop(depth, { radius = 9, turns = 1.5 } = {}) {
    const n = Math.round(depth / 45), { x, y, z } = this;
    for (let i = 1; i <= n; i++) {
      const a = (i / n) * turns * Math.PI * 2, r = radius * Math.sin((i / n) * Math.PI);
      this.x = x + Math.sin(a) * r;
      this.z = z + Math.cos(a) * r;
      this.y = y - depth * (i / n);
      this.push();
    }
    return this;
  }

  leap(x, y, z, heading) { this.points.push(null); Object.assign(this, { x, y, z, heading }); return this.push(); }
}

export const START = [0, 40, 0];
const t = new Turtle(...START);

// VI, dawn. Along.
t.go(470, 16, { sway: 26 }).mark('orrery');
// IX, morning. Around: two planets and then the sun, which winds you in and up.
t.round(1, 50, 130, 6, { name: 'planet1' }).go(170, 6);
t.round(-1, 58, 220, 12, { name: 'planet2' }).go(180, 10);
t.round(1, 80, 400, 92, { end: 56, name: 'sun' }).go(210, 20).mark('door');
// XII, noon. Up: inside the tower, out through its broken wall for a lap in the open, and back in.
export const SHAFT = { radius: 54, wall: 8, helix: 23, lap: 108 };
{
  const h = t.heading * RAD, cx = t.x + Math.cos(h) * SHAFT.helix, cz = t.z - Math.sin(h) * SHAFT.helix;
  t.wind(cx, cz, [{ turns: 0.95, r: SHAFT.helix, rise: 165 }]).mark('out')
    .wind(cx, cz, [{ turns: 0.30, r: SHAFT.lap, rise: 34 }, { turns: 0.52, r: SHAFT.lap, rise: 86 }, { turns: 0.30, r: SHAFT.helix, rise: 40 }]).mark('in')
    .wind(cx, cz, [{ turns: 0.93, r: SHAFT.helix, rise: 255 }]).mark('roof');
}
export const TOWER = { x: t.axis[0], z: t.axis[1], floor: t.marks.door.at[1] - 34, roof: t.marks.roof.at[1] };
// VI, dusk. Over: the world is turned over and you fly the street of a city that hangs from the sky, round the planet
// over its square.
t.go(150, 40).mark('over').go(250, 8, { sway: 34 });
t.round(-1, 62, 250, -4, { name: 'saturn' }).go(230, 4, { sway: 28 }).round(-1, 120, 110, 0).go(170, 0).mark('under');
// XII, midnight. Down, through the hourglass.
t.tip(125).mark('glass').drop(575, { radius: 5 }).mark('floor');
export const GLASS = { x: t.x, z: t.z, top: t.marks.glass.at[1] - 6, floor: t.y };
// And out of the face of the clock. Home, with everything at once.
export const FACE = { y: 430, out: SHAFT.radius + 24 };
t.leap(TOWER.x + Math.sin(20 * RAD) * FACE.out, FACE.y, TOWER.z + Math.cos(20 * RAD) * FACE.out, 200);
t.mark('face').go(360, -140).round(-1, 60, 150, -16, { name: 'moon1' }).go(150, -20).mark('flip').go(280, 18, { sway: 20 }).mark('flop').go(130, -30);
t.round(1, 64, 163, -20, { name: 'moon2' }).go(560, -46).mark('finish');

export const path = t.points, marks = t.marks;
export const track = new Track(path);

// Distance of each point of the path along the line.
const at = (() => {
  const out = [];
  let s = 0;
  for (const p of path) { if (p) s = track.project({ x: p[0], y: p[1], z: p[2] }, s, 10, 260); out.push(s); }
  return out;
})();
export const S = Object.fromEntries(Object.entries(marks).map(([name, m]) => [name, at[m.n]]));
export const circles = Object.fromEntries(t.circles.map((c) => [c.name, { ...c, s: at[c.from], to: at[c.to] }]));
