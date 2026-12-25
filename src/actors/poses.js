// A pose is a flat list of channels, so poses can be mixed and sprung with one loop.
// Angles are radians. Positive pitch leans forward, positive yaw turns left, positive roll drops the left side.
// Limb targets are metres from the shoulder or hip as [outward, up, forward].
// Arms are measured in the chest frame, legs in the body frame.

export const CH = {
  hipsPos: 0, hips: 3, spine: 6, chest: 9, head: 12,
  clav: [15, 17],      // up, forward
  arm: [19, 25],       // target, elbow pole
  hand: [31, 33],      // wrist bend, finger curl
  leg: [35, 41],       // target, knee pole
  foot: [47, 48],      // toe point
};
export const CHANNELS = 49;

function pose({ hipsPos = [0, 0, 0], hips = [0, 0, 0], spine = [0, 0, 0], chest = [0, 0, 0], head = [0, 0, 0], arms, armR = arms, legs, legR = legs }) {
  const p = new Float32Array(CHANNELS);
  p.set(hipsPos, CH.hipsPos);
  p.set(hips, CH.hips);
  p.set(spine, CH.spine);
  p.set(chest, CH.chest);
  p.set(head, CH.head);
  [arms, armR].forEach((a, i) => {
    p.set(a.clav || [0, 0], CH.clav[i]);
    p.set(a.at, CH.arm[i]);
    p.set(a.pole, CH.arm[i] + 3);
    p.set(a.hand || [0, 0.35], CH.hand[i]);
  });
  [legs, legR].forEach((l, i) => {
    p.set(l.at, CH.leg[i]);
    p.set(l.pole || [0.12, 0, 1], CH.leg[i] + 3);
    p[CH.foot[i]] = l.toe || 0;
  });
  return p;
}

export const POSES = {
  stand: pose({
    hipsPos: [0.035, -0.016, 0], hips: [-0.03, 0.14, 0.075], spine: [0.02, -0.06, -0.09], chest: [-0.06, -0.08, -0.05], head: [0.04, 0.06, 0.05],
    arms: { at: [0.13, -0.49, 0.05], pole: [0.5, -0.1, -1], hand: [0.05, 0.45] },
    armR: { at: [0.11, -0.5, 0.02], pole: [0.6, -0.1, -1], hand: [0.05, 0.5] },
    legs: { at: [0.085, -0.863, 0.1], pole: [0.35, 0, 1] },
    legR: { at: [0.015, -0.863, -0.04], pole: [0.25, 0, 1] },
  }),
  run: pose({
    hipsPos: [0, -0.05, 0], hips: [0.08, 0, 0], spine: [0.08, 0, 0], chest: [0.05, 0, 0], head: [-0.12, 0, 0],
    arms: { at: [0.1, -0.33, 0.12], pole: [0.35, -0.3, -1], hand: [0, 0.9] },
    legs: { at: [-0.01, -0.84, 0], pole: [0.05, 0, 1] },
  }),
  slide: pose({
    hipsPos: [0, -0.3, 0], hips: [-0.12, 0.35, 0], spine: [0.1, -0.12, 0], chest: [0.12, -0.15, 0], head: [-0.05, 0, 0],
    arms: { at: [0.42, -0.2, 0.2], pole: [0.2, -1, -0.4], hand: [-0.2, 0.2] },
    armR: { at: [0.42, -0.08, -0.22], pole: [0.2, -1, -0.4], hand: [-0.2, 0.2] },
    legs: { at: [0.1, -0.863, 0.42], pole: [0.25, 0.2, 1] },
    legR: { at: [0.12, -0.863, -0.3], pole: [0.5, 0, 1] },
  }),
  float: pose({
    hips: [-0.05, 0, 0.02], spine: [-0.04, 0, 0], chest: [-0.06, 0.05, 0], head: [0.06, 0, 0],
    arms: { at: [0.37, -0.31, 0.1], pole: [0.4, -0.4, -1], hand: [-0.2, 0.15] },
    armR: { at: [0.4, -0.25, 0.02], pole: [0.4, -0.5, -1], hand: [-0.2, 0.2] },
    legs: { at: [0.05, -0.64, 0.2], pole: [0.15, 0.3, 1], toe: 0.45 },
    legR: { at: [0.03, -0.81, -0.17], pole: [0.15, -0.1, 1], toe: 0.7 },
  }),
  rise: pose({
    hips: [0.12, 0, 0], spine: [0.16, 0, 0], chest: [0.1, 0, 0], head: [-0.25, 0, 0],
    arms: { at: [0.23, -0.4, 0.14], pole: [0.7, -0.1, -1], hand: [0.1, 0.7] },
    armR: { at: [0.26, -0.38, 0.02], pole: [0.7, -0.1, -1], hand: [0.1, 0.7] },
    legs: { at: [0.05, -0.47, 0.27], pole: [0.18, 0.5, 1], toe: 0.5 },
    legR: { at: [0.05, -0.6, 0.02], pole: [0.18, 0.1, 1], toe: 0.75 },
  }),
  fall: pose({
    hips: [-0.12, 0, 0], spine: [-0.18, 0, 0], chest: [-0.16, 0, 0], head: [0, 0, 0],
    arms: { clav: [0.12, 0], at: [0.45, 0.13, 0.12], pole: [0.25, -1, -0.5], hand: [-0.25, 0.1] },
    armR: { clav: [0.12, 0], at: [0.47, 0.05, 0.06], pole: [0.25, -1, -0.5], hand: [-0.25, 0.1] },
    legs: { at: [0.2, -0.64, -0.27], pole: [0.5, -0.4, 1], toe: 0.6 },
    legR: { at: [0.17, -0.72, -0.21], pole: [0.45, -0.4, 1], toe: 0.6 },
  }),
  swing: pose({
    hips: [-0.06, 0, 0], spine: [-0.1, 0, 0], chest: [-0.1, 0, 0], head: [0, 0, 0],
    arms: { at: [0.33, -0.33, -0.24], pole: [0.8, 0.1, -0.7], hand: [-0.15, 0.2] },
    legs: { at: [0.05, -0.79, -0.24], pole: [0.15, -0.2, 1], toe: 0.8 },
    legR: { at: [0.05, -0.62, 0.06], pole: [0.2, 0.25, 1], toe: 0.65 },
  }),
  dive: pose({
    hips: [-0.06, 0, 0], spine: [-0.1, 0, 0], chest: [-0.16, 0, 0], head: [0, 0, 0],
    arms: { clav: [-0.05, -0.12], at: [0.23, -0.46, -0.14], pole: [1, 0.05, -0.5], hand: [-0.12, 0.12] },
    legs: { at: [0.005, -0.855, -0.1], pole: [0.15, -0.1, 1], toe: 0.95 },
    legR: { at: [0.012, -0.815, -0.15], pole: [0.2, -0.1, 1], toe: 0.95 },
  }),
  cheer: pose({
    hipsPos: [0, 0, 0], hips: [-0.04, 0, 0], spine: [-0.08, 0, 0], chest: [-0.14, 0, 0], head: [-0.14, 0, 0],
    arms: { clav: [0.3, 0], at: [0.24, 0.42, 0.06], pole: [1, -0.1, -0.2], hand: [0, 0.9] },
    armR: { clav: [0.32, 0], at: [0.16, 0.47, 0.04], pole: [1, -0.1, -0.2], hand: [0, 0.9] },
    legs: { at: [0.1, -0.86, 0.03], pole: [0.35, 0, 1] },
    legR: { at: [0.1, -0.86, -0.03], pole: [0.35, 0, 1] },
  }),
  burst: pose({
    hips: [-0.14, 0, 0], spine: [-0.24, 0, 0], chest: [-0.24, 0, 0], head: [-0.05, 0, 0],
    arms: { clav: [0, 0.2], at: [-0.03, -0.27, 0.2], pole: [1, -0.5, 0.1], hand: [0.2, 0.9] },
    armR: { clav: [0, 0.2], at: [-0.01, -0.2, 0.23], pole: [1, -0.5, 0.1], hand: [0.2, 0.9] },
    legs: { at: [-0.03, -0.855, -0.13], pole: [0.1, -0.1, 1], toe: 1 },
    legR: { at: [-0.02, -0.84, -0.16], pole: [0.1, -0.1, 1], toe: 1 },
  }),
};

// How each outfit stands when nobody asks anything of it. Who is not here stands like the courier.
export const STANCES = {
  // Feet apart, a fist on the hip.
  shogun: pose({
    hipsPos: [0.01, -0.028, 0], hips: [-0.03, 0.2, 0.02], spine: [0, -0.06, -0.02], chest: [-0.08, -0.08, 0], head: [0.05, -0.04, 0],
    arms: { at: [0.17, -0.36, 0.09], pole: [1, -0.15, -0.6], hand: [0.15, 0.95] },
    armR: { at: [0.17, -0.48, 0.06], pole: [0.7, -0.1, -1], hand: [0.05, 0.8] },
    legs: { at: [0.13, -0.863, 0.13], pole: [0.35, 0, 1] },
    legR: { at: [0.1, -0.863, -0.08], pole: [0.45, 0, 1] },
  }),
  // Nobody told its legs that they have landed.
  orbit: pose({
    hipsPos: [0, 0.05, 0], hips: [-0.04, 0.08, 0.05], spine: [-0.04, 0, -0.04], chest: [-0.05, 0, 0], head: [0.06, 0.05, 0.05],
    arms: { at: [0.36, -0.27, 0.16], pole: [0.5, -0.5, -1], hand: [-0.2, 0.25] },
    armR: { at: [0.39, -0.2, 0.05], pole: [0.5, -0.6, -1], hand: [-0.25, 0.2] },
    legs: { at: [0.06, -0.69, 0.13], pole: [0.2, 0.1, 1], toe: 0.35 },
    legR: { at: [0.05, -0.76, -0.1], pole: [0.2, 0, 1], toe: 0.6 },
  }),
  // Chest out, both fists ready.
  vanguard: pose({
    hipsPos: [0, -0.022, 0], hips: [-0.03, 0.1, 0], spine: [-0.02, -0.03, 0], chest: [-0.1, -0.04, 0], head: [0.08, 0, 0],
    arms: { at: [0.24, -0.44, 0.07], pole: [0.8, 0, -1], hand: [0, 0.95] },
    armR: { at: [0.25, -0.44, 0], pole: [0.8, 0, -1], hand: [0, 0.95] },
    legs: { at: [0.13, -0.863, 0.1], pole: [0.35, 0, 1] },
    legR: { at: [0.13, -0.863, -0.09], pole: [0.45, 0, 1] },
  }),
  // Too heavy for its own arms.
  molten: pose({
    hipsPos: [0, -0.085, 0.02], hips: [0.1, 0.06, 0], spine: [0.15, 0, 0], chest: [0.2, 0, 0], head: [-0.34, 0, 0],
    arms: { clav: [-0.05, 0.12], at: [0.3, -0.42, 0.16], pole: [1, 0.1, -0.5], hand: [0.1, 0.6] },
    armR: { clav: [-0.05, 0.12], at: [0.3, -0.43, 0.08], pole: [1, 0.1, -0.5], hand: [0.1, 0.6] },
    legs: { at: [0.14, -0.863, 0.13], pole: [0.6, 0, 1] },
    legR: { at: [0.14, -0.863, -0.1], pole: [0.7, 0, 1] },
  }),
  // Above the ground, with open hands.
  astral: pose({
    hipsPos: [0, 0.07, 0], hips: [-0.04, 0.06, 0.02], spine: [-0.05, 0, 0], chest: [-0.08, -0.03, 0], head: [0.1, 0.02, 0],
    arms: { at: [0.33, -0.29, 0.2], pole: [0.4, -1, -0.5], hand: [-0.45, 0.12] },
    armR: { at: [0.33, -0.32, 0.12], pole: [0.4, -1, -0.5], hand: [-0.45, 0.16] },
    legs: { at: [-0.012, -0.735, 0.03], pole: [0.1, 0, 1], toe: 0.85 },
    legR: { at: [-0.004, -0.70, -0.05], pole: [0.15, 0, 1], toe: 0.95 },
  }),
  // Low and ready to jump.
  drake: pose({
    hipsPos: [0, -0.075, 0.01], hips: [0.08, 0.16, 0], spine: [0.08, -0.05, 0], chest: [0.1, -0.08, 0], head: [-0.2, -0.02, 0],
    arms: { at: [0.27, -0.36, 0.2], pole: [0.9, 0, -0.7], hand: [-0.12, 0.45] },
    armR: { at: [0.28, -0.4, 0.08], pole: [0.9, 0, -0.7], hand: [-0.12, 0.45] },
    legs: { at: [0.12, -0.863, 0.18], pole: [0.4, 0, 1] },
    legR: { at: [0.12, -0.863, -0.14], pole: [0.6, 0, 1] },
  }),
  // One foot before the other, a hand on the hip, and a question.
  kitsune: pose({
    hipsPos: [0.045, -0.018, 0], hips: [-0.02, 0.2, 0.1], spine: [0, -0.08, -0.12], chest: [-0.05, -0.1, -0.04], head: [0.05, 0.1, 0.12],
    arms: { at: [0.17, -0.34, 0.06], pole: [1, -0.1, -0.5], hand: [0.2, 0.6] },
    armR: { at: [0.13, -0.3, 0.3], pole: [0.8, -0.9, -0.4], hand: [-0.35, 0.2] },
    legs: { at: [0.0, -0.863, 0.15], pole: [0.2, 0, 1] },
    legR: { at: [0.035, -0.863, -0.04], pole: [0.3, 0, 1] },
  }),
  // As it stood in its box.
  clockwork: pose({
    head: [0.03, 0, 0],
    arms: { at: [0.09, -0.525, 0], pole: [0.4, 0, -1], hand: [0, 0.25] },
    legs: { at: [-0.03, -0.864, 0], pole: [0.1, 0, 1] },
  }),
  // Belly first.
  patches: pose({
    hipsPos: [0, -0.012, 0.02], hips: [-0.07, 0.06, 0.03], spine: [-0.07, 0, -0.03], chest: [0, 0, 0], head: [0.1, 0.06, 0.16],
    arms: { at: [0.31, -0.36, 0.14], pole: [0.8, -0.3, -0.8], hand: [-0.2, 0.3] },
    armR: { at: [0.32, -0.33, 0.1], pole: [0.8, -0.3, -0.8], hand: [-0.2, 0.3] },
    legs: { at: [0.07, -0.863, 0.05], pole: [0.1, 0, 1] },
    legR: { at: [0.07, -0.863, 0.0], pole: [0.1, 0, 1] },
  }),
};
export const HOVERS = new Set(['orbit', 'astral']);   // their feet never touch the ground

export function mixPose(out, pose, w) {
  if (w <= 0) return;
  for (let i = 0; i < CHANNELS; i++) out[i] += (pose[i] - out[i]) * w;
}

const FREQ = new Float32Array(CHANNELS).fill(11);
const DAMP = new Float32Array(CHANNELS).fill(0.8);
const tune = (from, count, freq, damp) => {
  FREQ.fill(freq, from, from + count);
  DAMP.fill(damp, from, from + count);
};
tune(CH.head, 3, 13, 0.9);
for (let i = 0; i < 2; i++) {
  tune(CH.clav[i], 2, 14, 0.75);
  tune(CH.arm[i], 6, 12.5, 0.68);
  tune(CH.hand[i], 2, 15, 0.7);
  tune(CH.leg[i], 3, 9.5 - i, 0.52);
  tune(CH.leg[i] + 3, 3, 10, 0.9);
}

/** Damped springs, one per channel. h must be small and fixed-ish, see Avatar.update. */
export function springPose(x, v, target, h) {
  for (let i = 0; i < CHANNELS; i++) {
    const w = FREQ[i];
    v[i] += (w * w * (target[i] - x[i]) - 2 * DAMP[i] * w * v[i]) * h;
    x[i] += v[i] * h;
  }
}
