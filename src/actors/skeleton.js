import * as THREE from 'three';

// Rest pose: standing, facing -Z, arms straight down, feet on y = 0. Every rest rotation is identity.
export const PELVIS_Y = 1.0;
export const SHOULDER = [-0.182, 1.436, 0.012];
export const ELBOW_Y = 1.152;
export const WRIST_Y = 0.898;
export const HIP = [-0.092, 0.965, 0.0];
export const KNEE_Y = 0.525;
export const ANKLE_Y = 0.1;
export const TAIL_ANGLES = [0.55, 1.7];
export const TAIL_YS = [1.03, 0.905, 0.78];

const sided = (s) => {
  const m = s === 'L' ? 1 : -1;
  const tails = [];
  TAIL_ANGLES.forEach((a, c) => {
    TAIL_YS.forEach((y, r) => {
      const x = -Math.sin(a) * 0.15;
      const z = Math.cos(a) * 0.115;
      tails.push([`tail${c}${r}${s}`, r ? `tail${c}${r - 1}${s}` : 'hips', x * m, y, z]);
    });
  });
  return [
    [`clav${s}`, 'chest', -0.03 * m, 1.43, 0.012],
    [`upper${s}`, `clav${s}`, SHOULDER[0] * m, SHOULDER[1], SHOULDER[2]],
    [`pad${s}`, `clav${s}`, SHOULDER[0] * m, SHOULDER[1], SHOULDER[2]],
    [`fore${s}`, `upper${s}`, SHOULDER[0] * m, ELBOW_Y, SHOULDER[2]],
    [`hand${s}`, `fore${s}`, SHOULDER[0] * m, WRIST_Y, SHOULDER[2]],
    [`grip${s}`, `hand${s}`, SHOULDER[0] * m, WRIST_Y - 0.09, SHOULDER[2]],
    [`thigh${s}`, 'hips', HIP[0] * m, HIP[1], HIP[2]],
    [`shin${s}`, `thigh${s}`, HIP[0] * m, KNEE_Y, HIP[2]],
    [`foot${s}`, `shin${s}`, HIP[0] * m, ANKLE_Y, HIP[2]],
    ...tails,
  ];
};

const DEFS = [
  ['hips', null, 0, PELVIS_Y, 0],
  ['spine', 'hips', 0, 1.1, 0.0],
  ['chest', 'spine', 0, 1.25, 0.0],
  ['neck', 'chest', 0, 1.485, 0.01],
  ['head', 'neck', 0, 1.56, 0.0],
  ...sided('L'),
  ...sided('R'),
];

export const BONE_INDEX = Object.fromEntries(DEFS.map((d, i) => [d[0], i]));

/** Bones keyed by name, positioned so the pelvis sits at the origin of the rig. */
export function createSkeleton() {
  const bones = {};
  const rest = {};
  const list = DEFS.map(([name, parent, x, y, z]) => {
    const bone = new THREE.Bone();
    bone.name = name;
    rest[name] = [x, y, z];
    const p = parent ? rest[parent] : [0, 0, 0];
    bone.position.set(x - p[0], y - p[1], z - p[2]);
    if (parent) bones[parent].add(bone);
    bones[name] = bone;
    return bone;
  });
  bones.hips.updateMatrixWorld(true);
  return { bones, skeleton: new THREE.Skeleton(list) };
}
