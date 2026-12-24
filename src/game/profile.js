import { cleanLook } from '../net/looks.js';
import { COLORS, cleanName } from '../net/protocol.js';
import { Owned, same } from './owned.js';

const FIRST = ['Swift', 'Salty', 'Lucky', 'Quiet', 'Rowdy', 'Tiny', 'Brave', 'Sleepy', 'Stormy', 'Golden'];
const LAST = ['Heron', 'Otter', 'Comet', 'Pilot', 'Gecko', 'Falcon', 'Kite', 'Mango', 'Fox', 'Lynx'];
const any = (list) => list[Math.floor(Math.random() * list.length)];
const makeUp = () => ({ name: `${any(FIRST)} ${any(LAST)}`, color: any(COLORS).id, look: cleanLook() });

function clean(raw) {
  const name = cleanName(raw.name);
  return {
    ...(name && { name }),
    ...(COLORS.some(({ id }) => id === raw.color) && { color: raw.color }),
    ...(raw.look && typeof raw.look === 'object' && { look: cleanLook(raw.look) }),
  };
}

// Who the player is to others: `name`, `color` and `look`. `hooked` counts flying lessons, `toured` the races flown home on
// each map, and both stay on the device.
export class Profile extends Owned {
  // Only stored once there is a reason to. src/game/moved.js fills an empty place with the name from the old address,
  // and may get to do so on a later visit.
  #guest = makeUp();
  plain = { look: cleanLook() };

  constructor(storage) {
    super('soar.racer', storage);
    this.refresh();
  }

  edit(change) {
    return super.edit((all) => {
      Object.assign(all, { ...this.#guest, ...clean(all) });
      return change(all);
    });
  }

  view(all) {
    const part = this.part(all, this.owner);
    Object.assign(this, this.#guest, clean(part));
    this.hooked = Number.isInteger(all.hooked) ? all.hooked : 0;
    this.toured = all.toured && typeof all.toured === 'object' ? all.toured : {};
    this.heard = this.recall(part.heard);
    return { profile: this.wire };
  }

  // What a race or the server gets to know.
  get wire() { return { name: this.name, color: this.color, look: this.look }; }

  // Takes any of name, color, look and hooked. What makes no sense is left as it was.
  change(patch) {
    const facts = Object.entries(clean(patch)).filter(([key, value]) => !same(value, this[key]));
    const { hooked = this.hooked } = patch;
    if (!facts.length && hooked === this.hooked) return;
    this.edit((all) => {
      Object.assign(this.part(all, this.owner), Object.fromEntries(facts));
      all.hooked = hooked;
    });
  }

  // One more race flown home on map `id`.
  tour(id) { this.edit((all) => { all.toured = { ...this.toured, [id]: (this.toured[id] ?? 0) + 1 }; }); }

  // ---- how Owned keeps it apart by player ----

  get mine() { return this.wire; }
  pick(part) { return clean(part); }
  put(part, facts) {
    for (const key of ['name', 'color', 'look']) delete part[key];
    Object.assign(part, facts);
  }
  said(player) { return clean(player); }
  // A look can have more to it since then. Nobody has chosen that yet, so it must not count as a change of ours.
  recall(heard) { return heard && clean(heard); }
  pack(facts, keys) { return Object.fromEntries(keys.map((key) => [key, facts[key]])); }
  after() { return this.#guest = makeUp(); }
}
