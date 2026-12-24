import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rng } from '../src/core/noise.js';
import { ITEMS } from '../src/net/protocol.js';
import {
  FIELD, LEAST, LEAVER, PLACEMENTS, POOL, START, TEAM_POINTS, TOP, advance, aiWorth, climb, floorOf, fresh, freshMap, levelAt, rankAt, rankName, reachAt, relicDeck, relicFor,
  soloElo, strengthOf, swingOf, teamElo, teamScore, teamWinner, xpFor,
} from '../src/net/ranked.js';

const random = rng(7), between = (lo, hi) => Math.round(lo + random() * (hi - lo)), any = (list) => list[Math.floor(random() * list.length)];
const shuffle = (list) => list.map((v) => [random(), v]).sort(([a], [b]) => a - b).map(([, v]) => v);
const sum = (list) => [...list].reduce((a, b) => a + b, 0), mean = (list) => sum(list) / list.length;
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);

// The field from first to last. Whoever has flown 50 races is past the quick part.
const field = (elos, over = () => ({})) => elos.map((elo, i) => ({ id: i + 1, elo, games: 50, team: null, party: null, ...over(i) }));
const equal = Array(FIELD).fill(START);
// Sides as a string from first to last, like '011010'.
const sides = (order, elos = equal, over = () => ({})) => field(elos, (i) => ({ team: Number(order[i]), home: true, ...over(i) }));
const flown = (order) => teamElo(order, teamWinner(order));
// Three on each side: strangers, duos or trios.
const COMPANY = [[null, null, null, null, null, null], [1, 1, null, null, null, null], [1, 1, null, 2, 2, null], [1, 1, 1, null, null, null], [1, 1, 1, 2, 2, 2]];
const squads = (elo, over = () => ({})) => { const company = any(COMPANY); return shuffle(field(Array.from(equal, elo), (i) => ({ team: i < 3 ? 0 : 1, party: company[i], home: true, ...over(i) }))); };
// Every way to be the same K: placements, the races after them, the usual, and from Diamond on.
const SAME = [[160, 0, 300, 2600], [72, 5, 300, 1749], [48, 50, 300, 1749], [32, 50, 1750, 2800]];

// docs/RANKED.md, written out again.
const E = (mine, theirs) => 1 / (1 + 10 ** ((theirs - mine) / 400));
const duels = (order, me) => order.filter((o) => o !== me).map((o) => Number(order.indexOf(me) < order.indexOf(o)) - E(me.elo, o.elo));
const onSide = (order, me, other) => order.filter((o) => (o.team !== me.team) === other);

// ---- solo ----

test('between six equal pilots a race moves 24, 14 and 5 points up and down', () => {
  assert.deepEqual([...soloElo(field(equal)).values()], [24, 14, 5, -5, -14, -24]);
});

test('a solo race moves everybody as the document says, to the nearest point', () => {
  for (const [k, games, lo, hi] of SAME) for (let i = 0; i < 100; i++) {
    const order = field(equal.map(() => between(lo, hi)), () => ({ games })), changes = soloElo(order);
    for (const me of order) near(changes.get(me.id), k * mean(duels(order, me)), 1, `K ${k}, ${me.elo} among ${order.map((r) => r.elo)}`);
  }
});

test('what some gain the others lose, to the point, alone and as a team', () => {
  for (const [k, games, lo, hi] of SAME) for (let i = 0; i < 300; i++) {
    const solo = field(equal.map(() => between(lo, hi)), () => ({ games })), team = squads(() => between(lo, hi), () => ({ games }));
    assert.equal(sum(soloElo(solo).values()), 0, `K ${k}: ${solo.map((r) => r.elo)}`);
    assert.equal(sum(flown(team).values()), 0, `K ${k}: ${team.map((r) => `${r.elo} on ${r.team}`)}`);
  }
});

test('an upset pays more than a win everybody expected', () => {
  const win = (theirs) => soloElo(field([1200, ...Array(5).fill(theirs)])).get(1), side = (theirs) => flown(sides('000111', [1200, 1200, 1200, theirs, theirs, theirs])).get(1);
  assert.deepEqual([win(1600), win(1200), win(800)], [44, 24, 4]);
  assert.ok(side(1600) > side(1200) && side(1200) > side(800) && side(800) > 0, `${side(1600)}, ${side(1200)}, ${side(800)}`);
});

test('a win never costs points and a lost team race never earns any, whoever flew', () => {
  for (let i = 0; i < 3000; i++) {
    const wild = () => ({ games: any([0, 2, 5, 50]), ai: random() < 0.4, left: random() < 0.1 }), elo = () => between(100, 2800);
    // People who left come behind everybody else, as the server puts them.
    const last = (order) => [...order.filter((r) => !r.left || r.ai), ...order.filter((r) => r.left && !r.ai)].map((r) => ({ ...r, left: r.left && !r.ai, home: !r.left || r.ai }));
    const solo = last(field(equal.map(elo), wild)), team = last(squads(elo, wild)), winner = teamWinner(team), changes = teamElo(team, winner);
    if (!solo[0].ai && !solo[0].left) assert.ok(soloElo(solo).get(solo[0].id) >= 0, JSON.stringify(solo));
    for (const r of team) if (!r.ai) assert.ok(r.team === winner && !r.left ? changes.get(r.id) >= 0 : changes.get(r.id) <= 0, `${changes.get(r.id)} for ${JSON.stringify(r)} when ${winner} won ${JSON.stringify(team)}`);
  }
});

test('placements move a rating most, the first ten races more than later ones, and from Diamond on least', () => {
  const swings = (elo) => [0, 2, 3, 9, 10, 500].map((games) => swingOf({ games, elo }));
  assert.deepEqual(swings(1749), [160, 160, 72, 72, 48, 48]);
  assert.deepEqual(swings(floorOf(15)), [160, 160, 32, 32, 32, 32]);
  assert.equal(rankName(15), 'Diamond I');
  assert.deepEqual([...soloElo(field(equal, () => ({ games: 0 }))).values()], [80, 48, 16, -16, -48, -80]);
});

// ---- team ----

test('in a team race the result weighs more than your own place', () => {
  // First and still beaten: 10, 2 and 1 against 8, 6 and 4.
  const lost = flown(sides('011100'));
  assert.deepEqual([...lost.values()], [-18, 26, 26, 26, -30, -30]);
  // Last and still a winner: 10, 8 and 1 against 6, 4 and 2.
  assert.deepEqual([...flown(sides('001110')).values()], [30, 30, -26, -26, -26, 18]);
  assert.ok(lost.get(1) > lost.get(5), 'first in a lost race loses less than last in it');
});

test('a team race moves everybody as the document says, unless that would cost a winner points or earn a loser some', () => {
  let bent = 0;
  for (const [k, games, lo, hi] of SAME) for (let i = 0; i < 100; i++) {
    const order = squads(() => between(lo, hi), () => ({ games })), winner = teamWinner(order), changes = teamElo(order, winner);
    const said = order.map((me) => {
      const won = me.team === winner, mine = strengthOf(onSide(order, me, false)), theirs = strengthOf(onSide(order, me, true));
      return { me, won, points: k * (won - E(mine, theirs)) + 12 * mean(onSide(order, me, true).map((o) => Number(order.indexOf(me) < order.indexOf(o)) - E(me.elo, o.elo))) };
    });
    if (said.some(({ won, points }) => (won ? points < 1 : points > -1))) { bent++; continue; }
    for (const { me, points } of said) near(changes.get(me.id), points, 1, `K ${k}`);
  }
  assert.ok(bent > 0 && bent < 100, `${bent} of 400 were that lopsided`);
});

test('passing a teammate changes nothing for either of you', () => {
  let passed = 0;
  for (let i = 0; i < 300; i++) {
    const order = squads(() => between(700, 1700)), at = order.findIndex((r, i) => r.team === order[i + 1]?.team);
    if (at < 0) continue;
    const swapped = order.with(at, order[at + 1]).with(at + 1, order[at]);
    assert.deepEqual(new Map([...flown(swapped)].sort()), new Map([...flown(order)].sort()));
    passed++;
  }
  assert.ok(passed > 200);
});

test('people who came together count for more than their ratings say', () => {
  const side = (...parties) => strengthOf(parties.map((party) => ({ elo: START, party })));
  assert.deepEqual([side(null, null, null), side(0, null, null), side(0, 0, null), side(null, 3, 3), side(0, 0, 0)], [START, START, START + 20, START + 20, START + 40]);
  const win = (party) => flown(sides('000111', equal, (i) => ({ party: i < 3 ? party : null }))).get(1);
  assert.ok(win(0) < win(null), 'so a trio wins less by beating three strangers');
});

test('nobody counts as more than 400 below the best of their own party, and only of their own', () => {
  const side = (...racers) => racers.map(([elo, party = null]) => ({ elo, party }));
  assert.equal(Math.round(strengthOf(side([1900, 0], [1900, 0], [100, 0]))), 1807);
  assert.equal(strengthOf(side([1900], [1900], [100])), 1300, 'strangers count as what they are');
  assert.equal(strengthOf(side([1900, 0], [100, 0], [100])), (1900 + 1500 + 100) / 3 + 20);
  assert.equal(strengthOf(side([1500, 0], [1200, 0], [1100, 0])), 3800 / 3 + 40, 'nor do friends who are not far apart');
  const gain = (weak) => teamElo([1, 2, 3, 4, 5, 6].map((id) => ({ id, team: id < 4 ? 0 : 1, party: id < 4 ? 0 : null, elo: id === 3 ? weak : id < 4 ? 1900 : 1500, games: 50, ai: false, left: false })), 0).get(1);
  assert.equal(gain(100), gain(1500), 'so there is nothing to gain by bringing one');
});

test('with everybody home there is no tie in any of the 20 ways to split six racers, and the better places win', () => {
  assert.equal(sum(TEAM_POINTS), 31);
  const ways = Array.from({ length: 64 }, (_, way) => [...way.toString(2).padStart(6, '0')].join('')).filter((way) => sum([...way].map(Number)) === 3);
  assert.equal(ways.length, 20);
  for (const way of ways) {
    const order = sides(way), [solar, lunar] = teamScore(order), places = [0, 1].map((team) => sum(order.map((r, i) => (r.team === team ? i + 1 : 0))));
    assert.notEqual(solar, lunar, way);
    assert.equal(solar + lunar, 31);
    assert.equal(teamWinner(order), places[0] < places[1] ? 0 : 1, `${way}: ${solar} to ${lunar} with places ${places}`);
  }
});

test('a level score goes to the side with the racer furthest in front', () => {
  const home = (n) => (i) => ({ home: i < n });
  assert.deepEqual(teamScore(sides('011001', equal, home(4))), [14, 14]);
  assert.equal(teamWinner(sides('011001', equal, home(4))), 0);
  assert.equal(teamWinner(sides('100110', equal, home(4))), 1);
  assert.deepEqual(teamScore(sides('100110', equal, home(0))), [0, 0]);
  assert.equal(teamWinner(sides('100110', equal, home(0))), 1, 'also when nobody got home');
});

// ---- AI racers ----

test('an AI racer is worth all of it up to Gold, less through Platinum and nothing from Diamond on, but losing to one costs at least half', () => {
  const worth = (won) => [LEAST, START, floorOf(9), floorOf(12), floorOf(15), 2600].map((elo) => aiWorth(elo, won));
  assert.deepEqual([9, 12, 15].map(rankName), ['Gold I', 'Platinum I', 'Diamond I']);
  assert.deepEqual(worth(true), [1, 1, 1, 0.5, 0, 0]);
  assert.deepEqual(worth(false), [1, 1, 1, 0.5, 0.5, 0.5]);
  for (let elo = floorOf(9); elo < floorOf(15); elo++) assert.ok(aiWorth(elo + 1, true) < aiWorth(elo, true));
  const lone = (place, elo) => soloElo(field(Array(FIELD).fill(elo), (i) => ({ ai: i + 1 !== place }))).get(place);
  assert.deepEqual([lone(1, START), lone(6, START), lone(1, 1750), lone(6, 1750)], [24, -24, 0, -8]);
});

// AI racers as the server draws them: around the rating of whoever they fly against, see `#crew` in server/Ranked.js.
function alone(mode, races) {
  let rating = fresh();
  const path = [];
  for (let n = 0; n < races; n++) {
    const { elo, games } = rating, me = { id: 1, elo, games, team: 0, party: null }, spread = mode === 'solo' ? 110 : 60;
    const crew = (count, over) => Array.from({ length: count }, (_, i) => ({ id: 240 + i, elo: elo + (count > 1 ? (i / (count - 1) - 0.5) * 2 * spread : 0), ai: true, games: 0, party: null, ...over }));
    const changes = mode === 'solo' ? soloElo([me, ...crew(5)]) : teamElo([me, ...crew(2, { team: 0 }), ...crew(3, { team: 1 })], 0);
    rating = advance(rating, { delta: changes.get(1), won: true, podium: true, good: true });
    path.push(rating.elo);
  }
  return { rating, path };
}

test('whoever beats AI racers a thousand times in a row ends in Platinum, and has long stopped climbing', () => {
  for (const mode of ['solo', 'team']) {
    const { rating, path } = alone(mode, 1000);
    assert.equal(rankName(rating.rank), 'Platinum III', `${mode}: ${rating.elo}`);
    assert.ok(rating.peak < floorOf(15), `${mode}: ${rating.peak}`);
    assert.equal(path.at(-1), path.at(150), 'the last 850 of them changed nothing');
    assert.ok(path.findIndex((elo) => elo >= floorOf(12)) < 40, 'Platinum itself is within reach of somebody who flies alone');
  }
});

// ---- leaving ----

test('whoever leaves comes last and loses some points on top', () => {
  assert.equal(LEAVER, 12);
  const changes = soloElo(field(equal, (i) => ({ left: i === 5 })));
  assert.deepEqual([...changes.values()], [24, 14, 5, -5, -14, -36]);
  const two = soloElo(field(equal, (i) => ({ left: i > 3 })));
  assert.deepEqual([two.get(5), two.get(6)], [-36, -36], 'nobody is better off for leaving a moment later');
  assert.equal(flown(sides('000111', equal, (i) => ({ left: i === 5, home: i < 5 }))).get(6), -42);
  const won = flown(sides('000110', equal, (i) => ({ left: i === 5, home: i < 5 })));
  assert.deepEqual([won.get(1), won.get(6)], [30, -42], 'the side may win without them, they do not');
});

test('whoever was left behind loses half, unless they came with the one who left', () => {
  // Lunar loses, and its last racer is gone. Ann and Ben are the other two.
  const race = (party) => flown(sides('000111', equal, (i) => ({ party: party[i - 3] ?? null, left: i === 5, home: i < 5 })));
  const full = flown(sides('000111')), [alone, friend] = [race([null, null, null]), race([null, 0, 0])];
  assert.deepEqual([full.get(4), full.get(5)], [-30, -30]);
  assert.deepEqual([alone.get(4), alone.get(5)], [-15, -15]);
  assert.equal(friend.get(4) > -20 && friend.get(5) < -28, true, `a stranger ${friend.get(4)}, a friend of the leaver ${friend.get(5)}`);
  const ai = flown(sides('000111', equal, (i) => ({ ai: i === 5, left: i === 5, home: i < 5 })));
  assert.equal(ai.get(4), -30, 'an AI racer never leaves anybody behind');
  assert.equal(race([null, null, null]).get(1), 30, 'and the winners win as much as ever');
});

// ---- ranks ----

const TABLE = Object.entries({
  Iron: [0, 700, 775], Bronze: [850, 925, 1000], Silver: [1075, 1150, 1225], Gold: [1300, 1375, 1450],
  Platinum: [1525, 1600, 1675], Diamond: [1750, 1825, 1900], Stratos: [1975, 2050, 2125], Sovereign: [2200],
}).flatMap(([tier, from]) => from.map((elo, i) => [tier === 'Sovereign' ? tier : `${tier} ${'I'.repeat(i + 1)}`, elo]));

test('every rank begins where the table says', () => {
  assert.equal(TABLE.length, TOP + 1);
  TABLE.forEach(([name, from], rank) => {
    assert.deepEqual([rankAt(from), floorOf(rank), rankName(rank)], [rank, from, name]);
    if (rank) assert.equal(rankAt(from - 1), rank - 1, `a point below ${name}`);
  });
  assert.deepEqual([rankAt(LEAST), rankAt(9000), rankName(null)], [0, TOP, 'Unranked']);
});

test('how far it is to the next rank', () => {
  assert.deepEqual(climb({ elo: 1075, rank: 6 }), { share: 0, left: 75 });
  assert.deepEqual(climb({ elo: 1120, rank: 6 }), { share: 0.6, left: 30 });
  assert.deepEqual(climb({ elo: 1060, rank: 6 }), { share: 0, left: 90 }, 'while the shield holds the rank it is more than one step');
  assert.deepEqual(climb({ elo: 2250, rank: TOP }), { share: 1, left: null });
  assert.deepEqual(climb({ elo: START, rank: null }), { share: 0, left: null });
});

const placed = (elo) => ({ ...fresh(), elo, peak: elo, rank: rankAt(elo), games: PLACEMENTS, placed: PLACEMENTS });
const after = (rating, ...deltas) => deltas.reduce((r, delta) => advance(r, { delta }), rating);
const standing = ({ elo, rank, held }) => [elo, rankName(rank), held];

test('the shield holds a rank once, is gone the second time, and is restored by getting back over the line', () => {
  const start = placed(1080);
  assert.deepEqual(standing(after(start, -10)), [1070, 'Silver I', true]);
  assert.deepEqual(standing(after(start, -10, -10)), [1060, 'Bronze III', false]);
  assert.deepEqual(standing(after(start, -10, 5)), [1075, 'Silver I', false]);
  assert.deepEqual(standing(after(start, -10, 5, -5)), [1070, 'Silver I', true], 'so it holds again');
  assert.deepEqual(standing(after(start, -10, -10, 14)), [1074, 'Bronze III', false]);
  assert.deepEqual(standing(after(start, -10, -10, 15)), [1075, 'Silver I', false]);
  assert.deepEqual(standing(after(placed(1080), -200)), [880, 'Silver I', true], 'however far below the first one ends');
  assert.deepEqual(standing(after(placed(1080), -200, -1)), [879, 'Bronze I', false], 'and then the rank is what the rating says');
  assert.deepEqual(standing(after(placed(1080), -200, 24, 0, 24)), [928, 'Silver I', true], 'a race that costs no points never takes a rank');
  assert.deepEqual(standing(after(placed(1080), -200, 24, -5)), [899, 'Bronze I', false], 'and gives no second shield either');
  assert.deepEqual(standing(after(start, 80)), [1160, 'Silver II', false]);
});

test('leaving goes through the shield', () => {
  assert.deepEqual(standing(advance(placed(1080), { delta: -36, left: true })), [1044, 'Bronze III', false]);
  assert.deepEqual(standing(advance(placed(1120), { delta: -36, left: true })), [1084, 'Silver I', false], 'above the line there is nothing to lose');
});

test('three placements hide the rank, and the best rating counts from the last of them', () => {
  const [one, two, three] = [[80], [80, -48], [80, -48, -16]].map((deltas) => after(fresh(), ...deltas));
  assert.deepEqual([fresh(), one, two, three].map((r) => [r.elo, r.rank, r.placed, r.peak]), [[1000, null, 0, 1000], [1080, null, 1, 1080], [1032, null, 2, 1032], [1016, 5, 3, 1016]]);
  assert.deepEqual([after(three, 24).peak, after(three, 24, -40).peak, after(three, 24, -40).placed], [1040, 1040, PLACEMENTS]);
});

test('wins, podiums and streaks are counted, and no rating falls below 100', () => {
  const race = (rating, good, won = false) => advance(rating, { delta: 0, good, won, podium: good }), run = [true, true, false, false, false, true];
  assert.deepEqual(run.reduce((list, good) => [...list, race(list.at(-1), good)], [fresh()]).map((r) => r.streak), [0, 1, 2, -1, -2, -3, 1]);
  const { games, wins, podiums } = race(race(race(fresh(), true, true), true), false);
  assert.deepEqual([games, wins, podiums], [3, 1, 2]);
  assert.deepEqual([after(placed(110), -36).elo, after(placed(110), -36, 5).elo], [LEAST, LEAST + 5]);
});

// ---- levels, the queue, maps and relics ----

test('every race flown to the end is worth something towards the level, and each level takes 50 more than the last', () => {
  const xp = (place, over = {}) => xpFor({ place, home: true, ...over });
  assert.deepEqual([xp(1, { won: true }), xp(2), xp(6), xp(6, { won: true }), xp(5, { home: false }), xp(6, { left: true, home: false })], [140, 100, 60, 90, 35, 0]);
  assert.deepEqual([0, 199, 200, 449, 450].map(levelAt), [
    { level: 1, into: 0, need: 200 }, { level: 1, into: 199, need: 200 }, { level: 2, into: 0, need: 250 }, { level: 2, into: 249, need: 250 }, { level: 3, into: 0, need: 300 },
  ]);
});

test('the search reaches 150 points, then 350, then everywhere', () => {
  assert.deepEqual([0, 4.9, 5, 8.9, 9, 60].map((s) => reachAt(s)), [150, 150, 350, 350, Infinity, Infinity]);
});

test('the map is the one that has gone unflown for longest', () => {
  const drawn = (flown, maps = POOL) => new Set(Array.from({ length: 200 }, () => freshMap(maps, flown, random)));
  assert.deepEqual([...drawn([[]])].sort((a, b) => a - b), POOL, 'at first it is any of them');
  assert.deepEqual([...drawn([[5, 6, 7]], [5, 6, 7])], [7], 'the third last, when all of them were flown');
  assert.deepEqual([...drawn([[5, 6, 7], [8, 9, 10], [11, 5, 6]])], [13], 'the one that nobody has had lately');
  assert.ok(!drawn([[8, 5, 6]]).has(8), 'never the last one');
  assert.deepEqual([...drawn([[5]], [5])], [5], 'unless there is no other');
});

test('every four relics have each kind once, and whoever leads gets a ward for a bolt', () => {
  const kinds = Object.keys(ITEMS), seen = new Set();
  for (let i = 0; i < 50; i++) {
    const deck = relicDeck(kinds, random);
    assert.equal(deck.length, kinds.length * 4);
    for (let at = 0; at < deck.length; at += kinds.length) assert.deepEqual(deck.slice(at, at + kinds.length).sort(), [...kinds].sort());
    seen.add(deck.join());
    deck.forEach((kind, n) => assert.deepEqual([relicFor(deck, n, false), relicFor(deck, n, true), relicFor(deck, n + deck.length, false)], [kind, kind === 'bolt' ? 'ward' : kind, kind]));
  }
  assert.ok(seen.size > 40, 'and no two races are alike');
});
