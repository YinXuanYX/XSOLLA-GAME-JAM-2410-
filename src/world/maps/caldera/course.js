import { beat } from '../beat.js';
import { registerMountain } from './prefabs.js';
import { ASH, HEART, LAKE, MAW, MOUTH, RIM, along, chuteAt, ground, path, track } from './route.js';

registerMountain();

// ---- fire ----

// The vents stand on the way, right where you come down. They blow under whoever falls in, and the harder you fall the
// higher you go.
const VENTS = [-316, -640, -838, -1035, -2640, -2830];
const vent = (z, o) => { const s = along(z, z < MOUTH.z ? 3000 : 0), p = track.at(s); return { kind: 'vent', s, world: [p.x, LAKE, p.z], radius: 14, column: 80, kick: 15, lift: 24, bounce: 0.5, fire: true, ...o }; };
const vents = VENTS.map((z, i) => vent(z, i ? {} : { radius: 19 }));
// Lava that falls from the throat's roof beside the line. It does not throw you, but you come out burning.
const veil = (z, r) => { const s = along(z), p = track.place(s, r, 0); return { kind: 'veil', s, world: [p.x, LAKE, p.z], radius: 7.5, column: 74, kick: 6, lift: 0, fire: true }; };
const veils = [veil(-1425, 10), veil(-1548, -10), veil(-1668, 10)];
const heartAt = along(HEART.z + 10), mouthAt = along(-1834, 2100), overAt = along(-1960, 2300), chuteTop = along(-2150, 2600), shoreAt = along(-2560, 3000);
// The mountain takes a breath under you, and out you go.
const heart = { kind: 'heart', s: heartAt, world: [HEART.x, LAKE, HEART.z - 2], radius: 48, column: 126, kick: 0, lift: 72, take: 0.86, fire: true };

// ---- lanterns ----

const lanterns = [];
const hang = (s, r, u) => lanterns.push({ s, side: lanterns.length % 2 ? 'right' : 'left', r, u });
for (const s of [64, 146, 230]) hang(s, 9, 11);
hang(312, 8, 9);
// One low lantern pulls you down into the vent, one high up catches you after it.
vents.slice(0, 4).forEach(({ s }, i, all) => { hang(s + 104, 9, 15); if (i === 0) hang(s + 188, 9, 12); if (all[i + 1]) hang(all[i + 1].s - 34, 7, 6); });
const mawAt = along(MAW.z);
for (const l of beat(vents[3].s + 180, mawAt - 22, 70)) hang(l.s, 9, 13);
for (const l of beat(mawAt + 44, heartAt - 70, 58)) hang(l.s, 7, 11);
// Nothing to hold on to in the shaft. Out in the open they hang far apart, because you fall as fast as a hook pulls.
for (const s of [mouthAt + 74, overAt + 10, overAt + 92]) hang(s, 9, 10);
for (const l of beat(overAt + 178, shoreAt - 30, 84)) hang(l.s, 9, 11);
hang(vents[4].s - 34, 7, 6); hang(vents[4].s + 104, 9, 15); hang(vents[5].s - 34, 7, 6); hang(vents[5].s + 104, 9, 15); hang(vents[5].s + 182, 9, 13); hang(vents[5].s + 262, 9, 13);

// ---- scenery ----

const world = (name, x, y, z, o = {}) => [name, null, 0, 0, { world: [x, y, z], fixed: true, ...o }];
// Something that stands on the far flank, beside the chute.
const onSlope = (name, z, r, sink, o = {}) => { const x = chuteAt(z) + r; return world(name, x, ground(x, z, 0) - sink, z, o); };

export default {
  id: 6, name: 'Cinder Maw', biome: 'ember', endless: false, race: true, whale: false, birds: 0, mist: false,
  tagline: 'In through the mouth. Out through the top.',
  deathY: LAKE + 2, path, bakedByRace: true, sight: 620,
  // What the scenery needs to know about where you are: the shaft, the ash, and where the mountain lets go.
  mountain: { heart: heartAt, mouth: mouthAt, over: overAt, ash: ASH },
  lanterns,
  gates: [
    { s: 236 }, { s: vents[0].s + 128, radius: 22 }, { s: vents[1].s + 112, radius: 21 }, { s: vents[2].s + 112, radius: 21 }, { s: vents[3].s + 112, radius: 21 }, { s: mawAt, radius: 20 }, { s: mawAt + 176, radius: 17 }, { s: heartAt - 96, radius: 18 },
    { s: heartAt + 150, radius: 19 }, { s: mouthAt + 48, radius: 26 }, { s: overAt + 150, radius: 22 }, { s: chuteTop + 40, radius: 20 }, { s: chuteTop + 262, radius: 19 }, { s: shoreAt + 20, radius: 20 }, { s: vents[4].s + 112, radius: 21 },
    { s: -14, finish: true, radius: 21 },
  ],
  currents: [
    { from: 58, to: vents[0].s - 24, radius: 46, show: 0, speed: 94 },
    { from: heartAt - 14, to: mouthAt + 56, radius: 80, show: 0, speed: 132, wild: true },
    { from: overAt + 40, to: shoreAt, radius: 52, show: 0, speed: 95 },
  ],
  relics: [330, 760, 1160, 1690, 2440, 2900, 3420],
  skim: { y: LAKE, high: 12, fire: true },
  pads: [...vents, ...veils, heart],
  // Bombs thrown out with you. They fall the way you fall, and there is always one to hook.
  rides: [
    { kind: 'bomb', from: mouthAt + 20, to: vents[5].s, r: 14, u: 13, speed: 101, every: 5.4, phase: 1.2, seconds: 1.9, fire: true },
    { kind: 'bomb', from: mouthAt + 20, to: vents[5].s, r: -15, u: 12, speed: 101, every: 5.4, phase: 3.9, seconds: 1.9, fire: true },
  ],
  hints: [
    { s: 0, text: 'Jump. Dive <b>into the fire</b>, it throws you back up.' }, { s: vents[0].s + 60, text: 'Fire makes you <b>faster</b>. Reach the next one before you burn out.' },
    { s: mawAt - 260, text: 'In through the mouth.' }, { s: heartAt - 170, text: 'Let go. The mountain does the rest.' }, { s: overAt, text: 'Hook a falling <b>bomb</b> and sling off it.' },
  ],
  podium: { ahead: 78, u: -19.55 },
  // s, right, up, spread, size, how many: smoke that hangs in one place.
  smoke: [[mawAt - 60, -86, 6, 26, 32, 5], [mawAt - 60, 88, 6, 26, 32, 5], [shoreAt + 10, -70, -4, 30, 36, 6], [shoreAt + 10, 74, -6, 30, 36, 6]],
  props: [
    world('rimRock', 0, RIM - 6, 14), ['cinderPad', 0, 0, -1.6, { fixed: true }],
    world('mountainSkin', 0, 0, 0), world('mountainFace', MAW.x, LAKE, MAW.z), world('throat', 0, 0, 0), world('bottle', 0, 0, 0),
    // The anvil the line ends at.
    ['anvil', 9999, 0, -20, { ahead: 92, fixed: true }], ['blade', 9999, 14, -18.6, { ahead: 109, yaw: 0.05, pitch: 0.28, fixed: true }], ['anvilRock', 9999, 0, -65, { ahead: 104 }], ['hammer', 9999, 96, -52, { ahead: 96, yaw: 0.7, tilt: 0.5, fixed: true }],
  ],
  // Too far to reach: x, y, z, scale. Decor draws them as one mesh.
  distant: [
    ['fang4', 345, -30, -300, 1.5], ['fang4', -390, -70, -560, 1.7], ['fang2', 370, -60, -760, 2.1], ['fang2', -380, -70, -980, 2],
    ['fang4', -400, -80, -2300, 1.7], ['fang2', 420, -80, -2700, 2.2], ['fang4', -350, -60, -2820, 1.6], ['fang2', 380, -70, -3080, 2.2],
  ],
  medals: { author: 50, gold: 58, silver: 74, bronze: 105 },
};
