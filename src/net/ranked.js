// The rules of Ranked as plain sums: ranks, ratings, team points, the queue and pilot levels. The server settles with them and
// the game draws them, so this file imports nothing. docs/RANKED.md has the reasons behind the numbers.

export const MODES = ['solo', 'team'];
export const FIELD = 6;        // racers in a match, people and AI together
export const SQUAD = 3;        // racers on a side, and the most people in a party
// Maps built for racing that take about the same time. Hourfall is twice as long, the three solo courses are over too soon.
export const POOL = [5, 6, 7, 8, 9, 10, 11, 13];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mean = (list) => list.reduce((sum, v) => sum + v, 0) / Math.max(1, list.length);

// ---- teams ----

// `color` is an index into COLORS. Neither is near the red and blue of the hooks, or a rival could be taken for a lantern.
export const TEAMS = [{ name: 'Solar', color: 0 }, { name: 'Lunar', color: 5 }];
// Two points for every place, and a little for getting home at all. They add up to an odd number, so with everybody home
// there is always a winner, and it is always the side that flew the better places.
export const TEAM_POINTS = [10, 8, 6, 4, 2, 1];

// `order` is the field from first to last as { team, home }. Whoever is not home scores nothing.
export function teamScore(order) {
  const score = [0, 0];
  order.forEach(({ team, home = true }, i) => { if (home) score[team] += TEAM_POINTS[i] ?? 0; });
  return score;
}

// A level score takes somebody who did not get home. Then the side with the racer furthest in front has it.
export function teamWinner(order) {
  const [solar, lunar] = teamScore(order);
  return solar === lunar ? order[0].team : solar > lunar ? 0 : 1;
}

// ---- ranks ----

// A rank is one number: three divisions for each tier, counted up from Iron I at 0, and one for Sovereign on top.
export const TIERS = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Stratos', 'Sovereign'];
export const TOP = 21;
const STEP = 75, GROUND = 700; // points in a division, and where Iron II begins

export const rankAt = (elo) => clamp(Math.floor((elo - GROUND) / STEP) + 1, 0, TOP);
export const floorOf = (rank) => (rank > 0 ? GROUND + STEP * (rank - 1) : 0);
export const tierOf = (rank) => Math.floor(rank / 3);
export const divisionOf = (rank) => (rank === TOP ? 0 : (rank % 3) + 1);
export const rankName = (rank) => (rank === null ? 'Unranked' : rank === TOP ? TIERS.at(-1) : `${TIERS[tierOf(rank)]} ${'I'.repeat(divisionOf(rank))}`);

// How far a rating has come in its division, 0 to 1, and the points to the next one. Null at the top and while unranked.
export function climb({ elo, rank }) {
  if (rank === null) return { share: 0, left: null };
  if (rank === TOP) return { share: 1, left: null };
  const to = floorOf(rank + 1);
  return { share: clamp((elo - (to - STEP)) / STEP, 0, 1), left: to - elo };
}

// ---- ratings ----

export const START = 1000, LEAST = 100;
export const PLACEMENTS = 3;                   // races until a rank is shown
export const LEAVER = 12;                      // points a leaver loses on top of coming last
const SETTLED = 10, HIGH = 1750;
const SWING = { placing: 160, settling: 72, usual: 48, high: 32 };
const SPARK = 12;                              // what beating the other side in person is worth, against `SWING` for the result
const STACK = [0, 0, 20, 40];                  // a duo and a trio fly better together than their ratings say
const GAP = 400;                               // nobody counts as further than this below the best of their party
const RELIEF = 0.5;                            // of a loss, when somebody you did not bring has left your side
const AI = { full: 1300, none: 1750, least: 0.5 };

// `rank` is null until placed. `held` says that the rating is below the rank, and the next race that loses points takes it.
// `streak` counts good races in a row, or bad ones below zero.
export const fresh = () => ({ elo: START, peak: START, rank: null, held: false, games: 0, wins: 0, podiums: 0, streak: 0, placed: 0 });

export const expected = (mine, theirs) => 1 / (1 + 10 ** ((theirs - mine) / 400));
// New ratings move fast to where they belong, high ones slowly.
export const swingOf = ({ games, elo }) => (games < PLACEMENTS ? SWING.placing : elo >= HIGH ? SWING.high : games < SETTLED ? SWING.settling : SWING.usual);

// What a duel with an AI racer counts, by how high you are. Beating one counts in full until you are in Gold, then less and
// less, and not at all from Diamond on, so the top is only reached against people. Losing to one always costs at least half.
export function aiWorth(elo, won) {
  const worth = clamp((AI.none - elo) / (AI.none - AI.full), 0, 1);
  return won ? worth : Math.max(AI.least, worth);
}

// Whole points, rounded together, so that what some gain is still what the others lose.
function whole(changes) {
  const parts = [...changes].map(([id, v]) => ({ id, low: Math.floor(v), rest: v - Math.floor(v) }));
  let odd = Math.round([...changes.values()].reduce((sum, v) => sum + v, 0)) - parts.reduce((sum, p) => sum + p.low, 0);
  for (const p of [...parts].sort((a, b) => b.rest - a.rest)) if (odd-- > 0) p.low++;
  return new Map(parts.map(({ id, low }) => [id, low + 0]));
}

// What a solo race does to the ratings: everyone has flown a duel against each of the others.
// `order` is the field from first to last as { id, elo, games, ai, left }. Returns points by id, for people only.
export function soloElo(order) {
  const changes = new Map();
  order.forEach((me, at) => {
    if (me.ai) return;
    const duels = order.filter((o) => o !== me).map((other) => {
      const won = !me.left && at < order.indexOf(other);
      return (other.ai ? aiWorth(me.elo, won) : 1) * (Number(won) - expected(me.elo, other.elo));
    });
    changes.set(me.id, swingOf(me) * mean(duels) - (me.left ? LEAVER : 0));
  });
  return whole(changes);
}

// What the people on a side can do: their average. Whoever comes with somebody much better counts as at most `GAP` worse, or
// bringing a weak account along would be a way to weak opponents.
const together = (side, r) => side.filter((o) => o === r || ((r.party ?? null) !== null && o.party === r.party));
export const skillOf = (side) => mean(side.map((r) => Math.max(r.elo, ...together(side, r).map((o) => o.elo - GAP))));

// How strong a side is: its skill, and a little for people who came together.
export const strengthOf = (side) => skillOf(side) + (STACK[Math.max(0, ...side.map((r) => together(side, r).length))] ?? 0);

// What a team race does to the ratings. A side wins or loses together, and that is nearly all of it. The rest is how many of
// the other side you beat yourself. Passing a teammate is worth nothing.
// `order` as in soloElo, with `team` and `party`, which is the same for people who came together and null for everybody else.
export function teamElo(order, winner) {
  const sides = [0, 1].map((team) => order.filter((r) => r.team === team)), strength = sides.map(strengthOf), changes = new Map();
  const parts = order.flatMap((me, at) => {
    if (me.ai) return [];
    const won = !me.left && me.team === winner, others = sides[1 - me.team], worth = (o, beat) => (o.ai ? aiWorth(me.elo, beat) : 1);
    const result = swingOf(me) * mean(others.map((o) => worth(o, won))) * (Number(won) - expected(strength[me.team], strength[1 - me.team]));
    const spark = SPARK * mean(others.map((o) => { const beat = !me.left && at < order.indexOf(o); return worth(o, beat) * (Number(beat) - expected(me.elo, o.elo)); }));
    // The winners never lose points and the losers never win any. `room` is how much of the spark that leaves.
    const room = (won ? spark < 0 : spark > 0) ? clamp((Math.abs(result) - 1) / Math.abs(spark), 0, 1) : 1;
    return [{ me, won, result, spark, room }];
  });
  // Among people alone every spark shrinks alike, or what some gain would no longer be what the others lose.
  const alike = parts.length === order.length ? Math.min(...parts.map((p) => p.room)) : 1;
  for (const { me, won, result, spark, room } of parts) {
    let points = result + spark * Math.min(room, alike);
    if (!won && !me.left && sides[me.team].some((r) => r.left && !r.ai && (r.party ?? null) !== (me.party ?? NaN))) points *= RELIEF;
    changes.set(me.id, points - (me.left ? LEAVER : 0));
  }
  return whole(changes);
}

// A rating after one more race. `good` keeps a streak alive. The first race that ends below your rank does not take it yet,
// unless you left, and one that costs no points never does.
export function advance(rating, { delta, won = false, podium = false, good = false, left = false }) {
  const elo = Math.max(LEAST, rating.elo + delta), placed = Math.min(PLACEMENTS, rating.placed + 1), at = rankAt(elo);
  const below = rating.rank !== null && at < rating.rank, held = below && !left && (!rating.held || delta >= 0);
  const rank = placed < PLACEMENTS ? null : held ? rating.rank : at;
  return {
    elo, rank, held, placed, peak: rating.rank === null ? elo : Math.max(rating.peak, elo), games: rating.games + 1,
    wins: rating.wins + Number(won), podiums: rating.podiums + Number(podium), streak: good ? Math.max(0, rating.streak) + 1 : Math.min(0, rating.streak) - 1,
  };
}

// ---- pilot levels ----

// Every ranked race flown to the end is worth something, whatever it did to the rating.
export const xpFor = ({ place, home, won = false, left = false }) => (left ? 0 : (home ? 60 : 25) + (FIELD - place) * 10 + (won ? 30 : 0));

const stepUp = (level) => 150 + 50 * level;
// The level, how much of it is behind you, and how much it takes to the next.
export function levelAt(xp) {
  let level = 1, into = Math.max(0, xp);
  while (into >= stepUp(level)) into -= stepUp(level++);
  return { level, into, need: stepUp(level) };
}

// ---- the queue ----

// [seconds waited, points]: how far from its own rating a party looks for others. Whoever has waited longest decides, and
// after `fill` seconds AI racers take the seats that are still free.
export const QUEUE = { reach: [[0, 150], [5, 350], [9, Infinity]], fill: 12 };
export const reachAt = (seconds, { reach } = QUEUE) => reach.findLast(([from]) => seconds >= from)?.[1] ?? reach[0][1];

// Seconds somebody who left a race has to wait, longer each time.
export const COOLDOWN = [60, 180, 600];

// ---- a match ----

// The map that has gone unflown for longest. `flown` has the last maps of each person, the newest first.
export function freshMap(maps, flown, random) {
  const tired = maps.map((id) => flown.reduce((sum, last) => sum + (last.includes(id) ? 1 / (last.indexOf(id) + 1) : 0), 0));
  const least = Math.min(...tired), rested = maps.filter((_, i) => tired[i] === least);
  return rested[Math.floor(random() * rested.length)];
}

// What the relics of a match hold. The first one you take holds the same as the first one anybody else takes, and so on, so
// nobody is lucky. Each run of `kinds.length` relics has every kind once.
export function relicDeck(kinds, random, rounds = 4) {
  return Array.from({ length: rounds }, () => {
    const bag = [...kinds];
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    return bag;
  }).flat();
}
// A bolt goes to the next racer in front, so whoever leads gets a ward for it.
export const relicFor = (deck, taken, leads) => { const kind = deck[taken % deck.length]; return kind === 'bolt' && leads ? 'ward' : kind; };
