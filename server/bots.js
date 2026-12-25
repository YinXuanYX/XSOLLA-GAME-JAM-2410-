import { Vector3 } from 'three';
import { clamp, lerp } from '../src/core/noise.js';
import { Pilot } from '../src/game/pilot.js';
import { Racer } from '../src/race/Racer.js';
import { CRESTS, OUTFITS, SCARVES, TRAILS } from '../src/net/looks.js';
import { FLAG } from '../src/net/protocol.js';

export const BOT_NAMES = [
  'Kestrel', 'Marlo', 'Tansy', 'Biscuit', 'Otis', 'Pim', 'Juniper', 'Rook', 'Wren', 'Sprocket', 'Nilo', 'Fable',
  'Hopper', 'Maple', 'Zuzu', 'Dash', 'Pepper', 'Quill', 'Bramble', 'Tully', 'Odette', 'Gizmo', 'Swift', 'Clover',
];

// `pick` takes one of a list. Every outfit is as likely as the next, however many colours it has, and most wear the crest that
// was made for it. Their trails are in their own colour, all but None, which no rival can have.
// Only players wear shop items. 24 is a multiple of both eight Courier paints and three per other outfit.
const free = (list) => list.filter(({ price }) => !price);
const crests = free(CRESTS), scarves = free(SCARVES);
const EVENLY = OUTFITS.flatMap(({ skins }) => {
  const paints = free(skins);
  return Array.from({ length: 24 }, (_, i) => paints[i % paints.length]);
});
const MOSTLY = [...Array(crests.length).fill(crests[0]), ...crests];
export const dressBot = (pick) => ({ skin: pick(EVENLY).id, crest: pick(MOSTLY).id, scarf: pick(scarves).id, trail: pick(TRAILS.slice(0, -1)).id, tint: 'own', reach: 'medium' });

// Ranges run from the slowest bot in a field to the fastest.
// effort: how hard it flies when nobody is near, `top`: the most it ever gives. hands: Pilot skill.
// reflex: seconds from the signal to the first move. spot: metres ahead of the people it likes to be.
// mercy: seconds a person is left alone after a hit. clumsy: may fumble when far ahead of everyone.
const FIELD = {
  easy: { effort: [0, 0.3], top: 0.45, hands: [0.55, 0.7], reflex: [0.9, 0.3], spot: [-260, 0], mercy: 12, clumsy: true },
  mixed: { effort: [0.1, 0.65], top: 0.85, hands: [0.55, 0.9], reflex: [0.75, 0.12], spot: [-220, 40], mercy: 8, clumsy: true },
  hard: { effort: [0.55, 1], top: 1, hands: [0.7, 1], reflex: [0.4, 0.06], spot: [-120, 110], mercy: 5, clumsy: false },
};
const BAND = 320;                // metres off its spot that turn an effort of 1 into 0
const CRUISE = [20, 99];         // metres a second a bot is happy with, at effort 0 and 1
const LOW = 24, SPRINT = 260;    // no dawdling this close above the drop, or this close to the line
const FUMBLE = { lead: 260, seconds: 3.5, rest: 9 };

// Characters for a grid of `count` bots, spread over the range so a field looks like a field.
export function castBots(level, count, random) {
  const f = FIELD[level], order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  return order.map((i) => {
    const rank = count > 1 ? clamp((i + random() * 0.6 - 0.3) / (count - 1), 0, 1) : 0.4 + random() * 0.4;
    const at = ([a, b]) => lerp(a, b, rank);
    return { rank, effort: at(f.effort), top: f.top, hands: at(f.hands), reflex: at(f.reflex) * (0.7 + random() * 0.6), spot: at(f.spot), mercy: f.mercy, clumsy: f.clumsy };
  });
}

// The rating of an AI racer in Ranked, for strengths from 0 to 1 in steps of a tenth. Measured in 121 races by the rules of
// Ranked on all of its maps, bots against bots, and set so that 1000 flies about as fast as a silver medal asks. On average
// they get home after 96, 83, 74, 68, 62, 53, 49, 47, 46, 45 and 43 s. A rating is only fair if it says how they fly, so
// measure again after changing anything about them.
const MEASURED = [400, 650, 930, 1175, 1400, 1830, 2100, 2290, 2470, 2620, 2860];
export const RATED = { least: MEASURED[0], most: 2600 };
export function ratedBot(elo, random) {
  const i = clamp(MEASURED.findLastIndex((m) => m <= elo), 0, MEASURED.length - 2), [low, high] = MEASURED.slice(i, i + 2);
  return rankedBot((i + (elo - low) / (high - low)) / (MEASURED.length - 1), random);
}

// `strength` runs from 0, somebody on their first evening, to 1, as good as a bot gets. Up to the middle they mostly learn to
// find the next lantern without stopping to look, after that to keep the speed up.
export function rankedBot(strength, random) {
  const t = clamp(strength, 0, 1);
  return {
    rank: t, effort: t < 0.4 ? lerp(0, 0.2, t / 0.4) : lerp(0.2, 1, (t - 0.4) / 0.6), top: 1, hands: lerp(0, 1, t ** 0.85), reflex: lerp(1.2, 0.07, t) * (0.7 + random() * 0.6),
    spot: 0, mercy: 5, clumsy: false, dither: Math.max(0, 2.1 * (1 - t / 0.55)),
  };
}

// A real Racer flown by a real Pilot. `character` only changes which keys get pressed and when.
export class Bot {
  constructor({ level, slot, rivals, character, random, items, fair, team }) {
    this.character = character;
    this.random = random;
    this.racer = new Racer(level, { slot, rivals, shared: true, items, fair, team });
    this.pilot = new Pilot(this.racer, { skill: character.hands, seed: 1 + Math.floor(random() * 1e9) });
    this.effort = character.effort;
    this.rush = 2.5;
    this.fumbling = 0;
    this.steady = FUMBLE.rest;
    this.held = 0;
    this.patience = 0;
    this.press = false;
    this.line = new Vector3();
  }

  // A few times a second. `people` is null when nobody else is really racing.
  // targets(kind) lists who a relic would hit, each with `bot` and `struck`, the seconds since their last hit.
  think({ people, length, targets }) {
    const { racer, character } = this;
    let want = character.effort;
    if (people) {
      const reference = lerp(people.last, people.first, character.rank);
      const spot = character.spot * (character.spot > 0 ? 1 - reference / length : 1); // nobody camps in front of the finish
      const lead = racer.s - reference - spot;
      want = clamp(want - lead / BAND, 0, character.top);
      const alone = racer.s - people.first;
      if (character.clumsy && this.steady <= 0 && !racer.inCurrent && alone > FUMBLE.lead) {
        this.fumbling = FUMBLE.seconds;
        this.steady = FUMBLE.rest * (1 + this.random()) * (alone > FUMBLE.lead * 2 ? 0.5 : 1);
      }
    }
    this.effort += (want - this.effort) * 0.35;
    this.press = this.held > this.patience && racer.jam <= 0 && this.#worth(racer.item, targets);
  }

  #worth(kind, targets) {
    if (kind === 'gale') return !this.racer.inCurrent && this.racer.flight.speed < 80;
    if (kind === 'bolt' || kind === 'pulse') {
      const hits = targets(kind);
      return hits.length > 0 && hits.every((h) => h.bot || h.struck > this.character.mercy);
    }
    return kind === 'ward';
  }

  step(dt) {
    const { racer, pilot } = this, { flight, level } = racer, v = flight.velocity;
    const early = racer.state === 'grid' || racer.sinceGo < this.character.reflex;
    if (racer.state === 'dead') { this.rush = 4; this.fumbling = 0; }
    this.rush -= dt;
    this.steady -= dt;
    this.fumbling -= dt;
    const line = level.flown(Math.min(racer.s + 12, level.track.length), this.line).y, { up } = flight, under = (line - flight.position.y) * up;
    const flatOut = this.rush > 0 || line - level.deathY < LOW || racer.s > level.track.length - SPRINT;
    const pace = flatOut ? CRUISE[1] : lerp(CRUISE[0], CRUISE[1], this.effort);
    const loose = !racer.inCurrent && under < 6, fast = flight.speed > pace;
    if (early || this.fumbling > 0 || (loose && fast && !(v.y * up < 0 && under > 0) && !pilot.side)) pilot.wait = Math.max(pilot.wait, 0.05);

    const { side } = pilot, input = pilot.step(dt);
    // `dither`: the seconds somebody takes to find the next lantern, about.
    if (this.character.dither && side && !pilot.side) pilot.wait += this.character.dither * (0.4 + 1.2 * this.random());
    // Letting go of a swing halfway round would throw it off the course, so it rides those out.
    if (pilot.side && !pilot.goal.swing && (this.fumbling > 0 || (loose && fast && v.y * up > -2 && pilot.held > 0.12))) input[pilot.side] = false;
    if (!racer.inCurrent && Math.hypot(v.x, v.z) > pace && !(under > 6 && v.y * up < 0)) input.moveZ = -1;
    if (early) { input.moveX = input.moveZ = 0; input.burst = false; }
    if (this.fumbling > 0) input.burst = false;

    if (!racer.item || racer.item === 'rolling') { this.held = 0; this.patience = 0.7 + this.random() * 2.6; } else this.held += dt;
    input.item = this.press;
    this.press = false;
    racer.step(dt, input);
  }

  snapshot(id, t) {
    const { racer, pilot } = this, { flight } = racer, { left, right } = flight.hooks;
    const on = {
      left: left.active, right: right.active, grounded: flight.grounded, dead: racer.state === 'dead', finished: racer.state === 'finished',
      ward: racer.ward > 0, gale: racer.gale > 0, jam: racer.jam > 0,
    };
    let flags = 0;
    for (const key in on) if (on[key]) flags |= FLAG[key];
    return { id, t, flags, position: flight.position, velocity: flight.velocity, yaw: pilot.yaw, s: racer.s, flow: racer.flow, left: left.anchor, right: right.anchor };
  }
}
