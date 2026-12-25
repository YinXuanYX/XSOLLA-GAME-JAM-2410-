import { Vector3 } from 'three';
import { DEATH_Y } from '../../core/constants.js';
import { COURSES } from '../courses.js';
import { Level } from '../level.js';
import { SQUALL, place } from './plan.js';
import { Way } from './way.js';

// A chase as a level without an end: legs from all the maps, of which only the one you are in is solid and drawn. Inside a
// squall nothing is solid. `source` yields the legs, see `draw` in plan.js. `gates` and `motes` only ever get longer, because
// a run goes by their numbers. All other lists hold what is near.
export class Chase extends Level {
  constructor(source, book, bakes, { seed = 0, props = true } = {}) {
    const way = new Way(source, bakes);
    way.need(0);
    super({ ...COURSES[4], track: way.road, gates: [], lanterns: [], relics: [], props: [], birds: 0, whale: false, sight: 420, hints: [{ s: 0, text: 'The storm is coming. Fly.' }] }, null, { props: false });
    const { stretches, gates, motes, lanterns, currents, line, lineS } = way;
    Object.assign(this, { way, stretches, gates, motes, lanterns, currents, line, lineS, seed, book, bakes, props, leg: -1, raised: new Map() });
    // The world of a map that is turned over is so here too. A squall always sets you upright.
    this.upAt = (s) => {
      const { map, at, a } = this.stretches[this.legAt(s)], own = s - at + a;
      return COURSES[map].turnovers?.some((t) => own >= t.from && own < t.to) && !this.squallAt(s) ? -1 : 1;
    };
    this.enter(0);
  }

  legAt(s, near = this.leg) {
    const { stretches } = this;
    let i = Math.max(0, near);
    while (s >= stretches[i].to) i++;
    while (i > 0 && s < stretches[i].from) i--;
    return i;
  }

  biomeAt(s) { return COURSES[this.stretches[this.legAt(s)].map].biome; }

  // How deep in a squall `s` is: 0 outside, 1 at the seam. The sign tells the way in (-) from the way out (+).
  squallAt(s) {
    const i = this.legAt(s), { from, to } = this.stretches[i];
    const out = i ? 1 - (s - from) / SQUALL.half : 0, into = 1 - (to - s) / SQUALL.half;
    return into > out ? -Math.max(0, into) : Math.max(0, out);
  }

  // Metres to the middle of the nearest squall.
  seamFrom(s) { const i = this.legAt(s), { from, to } = this.stretches[i]; return Math.min(i ? s - from : Infinity, to - s); }

  gravityAt(s) { return this.squallAt(s) ? 1 : COURSES[this.stretches[this.legAt(s)].map].gravity ?? 1; }

  // How fast this stretch can be flown, against the usual one. The storm slows down where everybody does.
  paceAt(s) { return this.stretches[this.legAt(s)].pace ?? 1; }

  // `ring` is the last one somebody flew through. On a climb it counts too, or they would fall all the way back down along it.
  lost(s, p, ring) {
    if (this.squallAt(s)) return p.y < this.track.at(s, _a).y - 110;
    const { map, shift } = this.stretches[this.legAt(s)], { deathY = DEATH_Y, fall } = COURSES[map];
    return fall ? (this.flown(ring && s > ring.s - 200 ? Math.max(s, ring.s) : s, _a).y - p.y) * this.upAt(s) > fall : p.y < deathY + shift[1];
  }

  // The next place only comes in sight in the middle of the squall.
  hidden(s, from) { return this.legAt(s) !== this.legAt(from); }

  // What somebody at `s` has to know, because nobody can know what comes next in a chase. `whirled`: they have been round a
  // planet before.
  tipAt(s, whirled) {
    if (this.upAt(s) > 0 && this.upAt(s + 170) < 0) return 'The world <b>turns over</b>. Everything falls up.';
    if (whirled || !this.lanterns.some((l) => l.swing && l.s < s + 190 && s < l.until && !this.hidden(l.s, s))) return null;
    return 'Hook the <b class="l">red</b> and <b class="r">blue</b> lantern with either hand and <b>hold on</b>';
  }

  // Called with every step of a run. Nothing stands in your way while a squall has you: it brings you to its middle from
  // wherever it caught you, and no rock may hold you there.
  enter(s, caught = false) {
    const leg = this.legAt(s), solid = !caught && Math.abs(this.squallAt(s)) < 0.2;
    if (leg === this.leg && solid === this.solid) return;
    if (leg !== this.leg) {
      this.leg = leg;
      this.way.need(leg);
      for (const i of this.raised.keys()) if (i && i < leg - 1) this.raised.delete(i);
      // Looking for somewhere far off, there may be more to lay.
      if (this.legAt(s) !== leg) return this.enter(s, caught);
    }
    this.solid = solid;
    this.solids.items = solid && this.props ? this.raise(leg) : [];
    this.solids.center.x = Infinity;
  }

  // Goes on with the course beyond what is needed now. For whoever draws it, once a picture.
  tend() { this.way.tend(this.leg); }

  // The pieces of its map that can be seen from a leg, as the survey in tools/legs.mjs wrote them down:
  // [name, first metre, last metre, x, y, z, yaw, tilt, scale, pitch, far].
  rowsOf({ map, a, b }) { return this.book.props[map].filter(([, from, to]) => to >= a && from <= b); }

  // What you can bump into and hook on a leg.
  raise(i) {
    if (!this.raised.has(i)) for (const step of this.raising(i)) void step;
    return this.raised.get(i);
  }

  // The same one piece at a time, for whoever builds it while the game goes on.
  *raising(i) {
    if (this.raised.has(i)) return;
    const s = this.stretches[i], items = [];
    for (const [name, , , x, y, z, yaw, tilt, scale, pitch, far] of this.rowsOf(s)) {
      if (far) continue;
      const keep = this.solids.items;
      this.solids.items = items;
      this.piece(name, place(s, _a.set(x, y, z)), yaw + s.turn, tilt, scale, { pitch });
      this.solids.items = keep;
      yield;
    }
    this.raised.set(i, items);
  }
}

const _a = new Vector3();
