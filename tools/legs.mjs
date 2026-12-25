// Finds the stretches of the maps that Stormchase may use, and proves each one.
// node tools/legs.mjs [mapId...] [--jobs 12] [--dry]
// Bots of four skills fly every stretch from the middle of the squall before it, much further off its line than anybody can
// be there, and from every ring a fall may put you back at, to the middle of the next squall. Where they are then lies well
// within where they may start here, so any stretch can follow any other. tools/chase.mjs checks that on whole chases.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { FLIGHT } from '../src/core/constants.js';
import { Pilot } from '../src/game/pilot.js';
import { Run } from '../src/game/run.js';
import { Chase } from '../src/world/chase/Chase.js';
import { EYE, LIFT, LINE, SQUALL, TURN, follow, jointsOf } from '../src/world/chase/plan.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from './bakes.mjs';

const MAPS = [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13], VIEW = 420, LENGTHS = [860, 1060, 1340];
// Metres from one stretch to the next. Most of the volcano is closed, and much of Hourfall is swings that have to fit in whole,
// so what is left of them is looked at more closely.
const EVERY = { 6: 30, 12: 30 };
// Stretches that need rules a chase does not have: the shaft that throws you up, the hand that slaps, the clash.
const CLOSED = { 6: [[0, 420], [1840, 2620]], 10: [[0, 1240]], 11: [[1700, 2260]] };
const SIGN = 100;   // metres of its stretch there have to be on either side of a sign
const round = (v, n = 1) => Math.round(v * 10 ** n) / 10 ** n;
const bakes = readBakes();

function survey(id) {
  const course = COURSES[id], level = new Level(course, bakes[id]), { track } = level, spots = [];
  for (let s = 0; s <= track.length; s += 10) spots.push([s, track.at(s).clone()]);
  const props = [], file = (piece, tilt, far, seen = null) => {
    const { center, radius } = piece.item.sphere, near = spots.filter(([, p]) => p.distanceTo(center) - radius < (far ? 1500 : VIEW));
    if (seen || near.length) props.push([piece.name, ...(seen ?? [near[0][0], near.at(-1)[0]]), ...piece.position.toArray().map((v) => round(v)), round(piece.yaw, 3), round(tilt, 3), round(piece.scale, 3), round(piece.options.pitch ?? 0, 3), far ? 1 : 0]);
  };
  // The marquee signs of Stormcrown are made to measure for their place, so they stay there.
  const signs = new Set(level.signs.flatMap((sign) => Object.values(sign))), SIGNS = id === 2 ? /^(brackets|posts|gantry|sling|portal|sign|arrow_)/ : /^$/;
  for (const p of level.placements) if (SIGNS.test(p.name) || signs.has(p)) continue; else if (!p.options.tunnel) file(p, p.options.tilt ?? 0); else props.push([p.name, p.options.tunnel[0] - VIEW, p.options.tunnel[1] + 40, 0, 0, 0, 0, 0, 1, 0, 0]);
  // A sign belongs to the way it stands on, so it comes with the stretches that go past it, however far it can be seen from.
  for (const w of level.waymarks) file(w, w.roll && w.name.endsWith('arrow') ? w.roll : 0, false, [w.s + SIGN, w.s - SIGN]);
  for (const [name, s, r, u, scale = 3] of course.vistas ?? []) if (s < track.length) file(level.piece(name, track.place(s, r, u).clone(), s * 0.7, 0, scale), 0, true);
  const shut = [...(CLOSED[id] ?? []), ...track.leaps.map((l) => [l.s - 200, l.s + 200])];
  // A swing comes whole, with room to take hold of it and to let go, or not at all.
  const swings = course.lanterns.filter((l) => l.swing).map((l) => [l.s - 100, l.to + 60]), whole = (a, b) => swings.every(([x, y]) => (x >= a && y <= b) || x > b || y < a);
  const dug = course.props.filter((p) => p[4]?.tunnel).map((p) => p[4].tunnel);
  // A squall takes over from the line of the map here, so it must not dive there, and no cave may stick out of it.
  const clear = (s) => !dug.some(([a, b]) => s > a - 130 && s < b + 130), joint = (s) => Math.abs(track.tangent(s).y) < 0.36;
  const seam = (s, side) => clear(s) && joint(s + side * SQUALL.half);
  const wants = [];
  for (const long of LENGTHS) {
    if (!CLOSED[id]?.some(([a]) => a === 0) && seam(long, -1) && whole(0, long - SQUALL.half)) wants.push({ map: id, a: 0, b: long });
    for (let a = 60; a + long < track.length - 20; a += EVERY[id] ?? 80) {
      const b = a + long;
      if (seam(a, 1) && seam(b, -1) && !shut.some(([x, y]) => x < b && y > a) && whole(a + SQUALL.half, b - SQUALL.half)) wants.push({ map: id, a, b });
    }
  }
  // What it looks like from above, for whoever plans a chase without building the map.
  const line = Array.from({ length: Math.floor(track.length / LINE) + 1 }, (_, i) => { const p = track.at(i * LINE); return [round(p.x), round(p.z)]; });
  return { props, wants, line };
}

// Every way the wind can hold you in the middle of a squall: [metres right, metres up] of its line at full speed, in a
// squall that turns and climbs as hard as any. No hook reaches anything from there, so this is all there is to know about
// what came before. tools/chase.mjs measures how far off anybody really is. The last one is the ring a fall puts you back
// at, at the speed it gives you.
const WAYS = [[0, 0, 1, 1], [12, 0, -1, 1], [-12, 0, 1, -1], [0, 12, -1, -1], [0, -10, 0.5, 1], null];

// Flies one leg from the middle of the squall before it, or from one of its rings, the first if none is given, to the middle
// of the next one.
function fly(level, which, options, way, ring = level.gates.findIndex((g) => Math.abs(g.s - level.stretches[which].from - EYE) < 1)) {
  const run = new Run(level), pilot = new Pilot(run, options), { from, to } = level.stretches[which], out = { falls: 0, crashes: 0, end: null };
  if (which || ring >= 0) {
    if (ring < 0) throw new Error('no ring behind the squall');
    run.checkpoint = way ? ring - 1 : ring;
    run.nextGate = way ? ring : ring + 1;
    run.respawn();
    if (way) {
      const { flight } = run;
      flight.reset(level.track.place(from, way[0], way[1]), level.track.tangent(from).clone().multiplyScalar(SQUALL.speed));
      flight.overdrive = SQUALL.speed - FLIGHT.CAP;
      run.s = from;
      level.enter(from + 1);
    }
    pilot.yaw = level.track.yaw(run.s + 20);
    if (run.state !== 'running') throw new Error('the bot is not where it should be');
  }
  let since = null;
  for (let i = 0; i < 60 * 140 && out.end === null; i++) {
    run.wall = -1e9;   // no storm, only the way
    run.step(FLIGHT.STEP, pilot.step(FLIGHT.STEP));
    for (const e of run.drain()) {
      if (e.type === 'die') { out.falls++; out.where ??= `${e.cause} at ${Math.round(run.s - level.stretches[which].at + level.stretches[which].a)}`; }
      if (e.type === 'crash') { out.crashes++; out.where ??= `hit at ${Math.round(run.s - level.stretches[which].at + level.stretches[which].a)}`; }
    }
    if (since === null && run.s >= from + (which ? EYE : 0)) since = [run.s, run.time];
    if (run.s >= to - SQUALL.half && !out.pace) out.pace = (run.s - since[0]) / (run.time - since[1]);
    if (run.s >= to && run.state === 'running') {
      out.end = run.time;
      const off = _v.subVectors(run.flight.position, level.track.at(run.s)), right = level.track.right(run.s);
      Object.assign(out, { side: Math.abs(off.dot(right)), high: Math.abs(off.y), slow: run.flight.speed });
    }
  }
  return out;
}

const LEAD = { map: 1, a: 0, b: 560 }, TAIL = { map: 1, a: 1300, b: 1900 };
function prove(want, props) {
  const leg = { ...want, joints: jointsOf(want, bakes) };
  const first = leg.a === 0, flights = [];
  let rings = 0;
  // The squall you come out of is the one the way asks for, and the next one turns the other way.
  const levels = new Map(), levelFor = (way) => {
    const [, , turn, lift] = way ?? [0, 0, 0, 0], key = `${turn} ${lift}`, bend = (k) => ({ kind: 'whirl', turn: k * turn * TURN, lift: k * lift * LIFT, spin: 1, seed: 0.5 });
    if (!levels.has(key)) levels.set(key, new Chase(follow(first ? [leg, { ...TAIL, way: bend(1) }] : [LEAD, { ...leg, way: bend(1) }, { ...TAIL, way: bend(-1) }], bakes), { props }, bakes));
    return levels.get(key);
  };
  for (const [name, skill, most, ways] of [['expert', 1, 0, WAYS], ['good', 0.7, 0, WAYS], ['casual', 0.4, 1, WAYS.slice(2, 5)], ['beginner', 0.1, 3, WAYS.slice(4)]]) {
    for (const [i, way] of ways.entries()) {
      const f = fly(levelFor(way), first ? 0 : 1, { skill, seed: 5 + i * 97 }, way);
      if (f.end === null) return { leg, why: `${name} never gets through`, where: f.where };
      if (f.falls > most) return { leg, why: `${name} falls ${f.falls} times`, where: f.where };
      if (skill === 1 && f.crashes) return { leg, why: 'expert hits something', where: f.where };
      // Nobody may leave it further off than others have been let in.
      if (f.side > 10 || f.high > 8 || f.slow < 90) return { leg, why: `${name} is out of the wind`, where: `${f.side.toFixed(0)} m aside, ${f.high.toFixed(0)} m high or low, ${f.slow.toFixed(0)} m/s, falls ${f.falls}, way ${JSON.stringify(way)}` };
      flights.push(f);
    }
  }
  // Wherever you fall, the ring you wake up at has to lead on.
  const level = levelFor([0, 0, 1, 1]), which = first ? 0 : 1, { from, to } = level.stretches[which];
  for (const [ring, { s }] of level.gates.entries()) {
    if (s < from + (first ? 0 : EYE + 1) || s > to - SQUALL.half) continue;
    for (const [name, skill, most] of [['expert', 1, 0], ['good', 0.7, 1], ['casual', 0.4, 2], ['beginner', 0.1, 4]]) {
      const f = fly(level, which, { skill, seed: 7 + ring * 31 }, null, ring);
      if (f.end === null || f.falls > most) return { leg, why: `${name} is lost behind a ring`, where: `ring at ${Math.round(s - level.stretches[which].at + leg.a)}, falls ${f.falls}, ${f.where}` };
      rings++;
    }
  }
  const worst = (key, pick) => pick(...flights.map((f) => f[key]));
  return { rings, leg: { ...leg, pace: round(Math.max(...flights.slice(0, 6).map((f) => f.pace)) / 76, 2) }, flights: flights.length, side: worst('side', Math.max), high: worst('high', Math.max), slow: worst('slow', Math.min) };
}
const _v = new Vector3();

if (!isMainThread) {
  const { task, id, wants, props } = workerData;
  parentPort.postMessage(task === 'survey' ? survey(id) : wants.map((leg) => prove(leg, props)));
} else {
  const args = process.argv.slice(2), at = args.indexOf('--jobs'), jobs = at >= 0 ? Number(args[at + 1]) : 12;
  const ids = args.filter((a, i) => /^\d+$/.test(a) && i !== at + 1).map(Number), maps = ids.length ? ids : MAPS, t0 = performance.now();
  const work = (data) => new Promise((resolve, reject) => new Worker(fileURLToPath(import.meta.url), { workerData: data }).once('message', resolve).once('error', reject));
  const pool = async (list, run) => { const out = []; let next = 0; await Promise.all(Array.from({ length: jobs }, async () => { while (next < list.length) { const i = next++; out[i] = await run(list[i]); } })); return out; };
  const surveys = await pool(maps, (id) => work({ task: 'survey', id }));
  const props = Object.fromEntries(maps.map((id, i) => [id, surveys[i].props])), lead = props[1] ?? (await work({ task: 'survey', id: 1 })).props;
  const batches = surveys.flatMap(({ wants }, i) => { const out = []; for (let k = 0; k < wants.length; k += 5) out.push({ id: maps[i], wants: wants.slice(k, k + 5) }); return out; });
  console.log(`${surveys.reduce((n, s) => n + s.wants.length, 0)} stretches to fly, surveyed in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  const results = (await pool(batches, ({ id, wants }) => work({ task: 'prove', wants, props: { 1: lead, [id]: props[id] } }))).flat();
  const good = results.filter((r) => !r.why), bad = results.filter((r) => r.why);
  for (const id of maps) {
    const of = (list) => list.filter((r) => r.leg.map === id), why = {};
    for (const r of of(bad)) why[r.why.replace(/\d+ times/, 'too often')] = (why[r.why.replace(/\d+ times/, 'too often')] ?? 0) + 1;
    console.log(`${COURSES[id].name.padEnd(15)} ${String(of(good).length).padStart(3)} of ${of(results).length} proven   ${Object.entries(why).map(([k, n]) => `${n}x ${k}`).join(', ')}`);
  }
  if (args.includes('--why')) for (const r of bad) console.log(`  ${r.leg.map}:${r.leg.a}-${r.leg.b} ${r.why} ${r.where ?? ''}`);
  console.log(`${good.reduce((n, r) => n + r.flights, 0)} flights through proven stretches, and ${good.reduce((n, r) => n + r.rings, 0)} on from their rings. In the middle of the next squall they were at most ${Math.max(...good.map((r) => r.side)).toFixed(1)} m to the side, ${Math.max(...good.map((r) => r.high)).toFixed(1)} m high or low, and never under ${Math.min(...good.map((r) => r.slow)).toFixed(0)} m/s`);
  console.log(`${((performance.now() - t0) / 1000).toFixed(0)} s`);
  if (!args.includes('--dry')) {
    const legs = good.map((r) => r.leg), rows = (list, deep) => `[${list.map((row) => `\n${deep}  ${JSON.stringify(row)}`).join(',')}]`, short = (list) => `${rows(list.map(({ map, a, b, pace, joints }) => [map, a, b, pace, ...joints.flat()]), '  ')}.map(leg)`;
    const byMap = (of) => `{\n${maps.map((id, i) => `    ${id}: ${of(id, i)},`).join('\n')}\n  }`;
    writeFileSync(new URL('../src/world/chase/legs.js', import.meta.url), `// Made by tools/legs.mjs. Every leg in here has been flown.
const leg = ([map, a, b, pace, ...at]) => ({ map, a, b, pace, joints: [at.slice(0, 5), at.slice(5)] });
export default {
  maps: ${JSON.stringify(maps.filter((id) => legs.some((l) => l.map === id && l.a)))},
  starts: ${short(legs.filter((l) => !l.a))},
  legs: ${short(legs.filter((l) => l.a))},
  lines: ${byMap((id, i) => JSON.stringify(surveys[i].line))},
  props: ${byMap((id) => rows(props[id], '    '))},
};
`);
  }
}
