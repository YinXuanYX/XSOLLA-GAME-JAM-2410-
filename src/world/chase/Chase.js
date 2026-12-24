import { Vector3 } from 'three';
import { DEATH_Y } from '../../core/constants.js';
import { COURSES } from '../courses.js';
import { Level } from '../level.js';
import { SQUALL, join, place } from './plan.js';

// One chase as a level: many legs, of which only the one you are in is solid and drawn. Inside a squall nothing is solid.
export class Chase extends Level {
  constructor(legs, book, bakes, { seed = 0, props = true } = {}) {
    const { stretches, line, ...course } = join(legs, bakes);
    super({ ...COURSES[4], ...course, props: [], birds: 0, whale: false, sight: 420, hints: [{ s: 0, text: 'The storm is coming. Fly.' }] }, { line }, { props: false });
    Object.assign(this, { seed, book, bakes, stretches, props, leg: -1 });
    this.raised = new Map();
    this.enter(0);
  }

  legAt(s, near = this.leg) {
    const { stretches } = this;
    let i = Math.max(0, near);
    while (i < stretches.length - 1 && s >= stretches[i].to) i++;
    while (i > 0 && s < stretches[i].from) i--;
    return i;
  }

  biomeAt(s) { return COURSES[this.stretches[this.legAt(s)].map].biome; }

  // How deep in a squall `s` is: 0 outside, 1 at the seam. The sign tells the way in (-) from the way out (+).
  squallAt(s) {
    const i = this.legAt(s), { from, to } = this.stretches[i];
    const out = i ? 1 - (s - from) / SQUALL.half : 0, into = i < this.stretches.length - 1 ? 1 - (to - s) / SQUALL.half : 0;
    return into > out ? -Math.max(0, into) : Math.max(0, out);
  }

  // Metres to the middle of the nearest squall.
  seamFrom(s) { const i = this.legAt(s), { from, to } = this.stretches[i]; return Math.min(i ? s - from : Infinity, i < this.stretches.length - 1 ? to - s : Infinity); }

  gravityAt(s) { return this.squallAt(s) ? 1 : COURSES[this.stretches[this.legAt(s)].map].gravity ?? 1; }

  // How fast this stretch can be flown, against the usual one. The storm slows down where everybody does.
  paceAt(s) { return this.stretches[this.legAt(s)].pace ?? 1; }

  deathAt(s) {
    if (Math.abs(this.squallAt(s)) > 0) return this.track.at(s, _a).y - 110;
    const { map, shift } = this.stretches[this.legAt(s)], { deathY = DEATH_Y, fall } = COURSES[map];
    return fall ? this.flown(s, _a).y - fall : deathY + shift[1];
  }

  // The next place only comes in sight in the middle of the squall.
  hidden(s, from) { return this.legAt(s) !== this.legAt(from); }

  // Called with every step of a run. Nothing stands in your way while a squall has you: it brings you to its middle from
  // wherever it caught you, and no rock may hold you there.
  enter(s, caught = false) {
    const leg = this.legAt(s), solid = !caught && Math.abs(this.squallAt(s)) < 0.2;
    if (leg === this.leg && solid === this.solid) return;
    this.leg = leg;
    this.solid = solid;
    this.solids.items = solid && this.props ? this.raise(leg) : [];
    this.solids.center.x = Infinity;
  }

  // The pieces of its map that can be seen from a leg, as the survey in tools/legs.mjs wrote them down:
  // [name, first metre, last metre, x, y, z, yaw, tilt, scale, pitch, far].
  rowsOf({ map, a, b }) { return this.book.props[map].filter(([, from, to]) => to >= a && from <= b); }

  // What you can bump into and hook on a leg.
  raise(i) {
    if (this.raised.has(i)) return this.raised.get(i);
    const s = this.stretches[i], keep = this.solids.items, items = this.solids.items = [];
    for (const [name, , , x, y, z, yaw, tilt, scale, pitch, far] of this.rowsOf(s)) if (!far) this.piece(name, place(s, _a.set(x, y, z)), yaw + s.turn, tilt, scale, { pitch });
    this.solids.items = keep;
    this.raised.set(i, items);
    return items;
  }
}

const _a = new Vector3();
