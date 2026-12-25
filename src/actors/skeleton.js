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

// Only some outfits have these, and each says where: a wing of three joints on each side, things that spin, and jets that
// grow and shrink.
const EXTRA = ['wing0', 'wing1', 'wing2', 'jet'].flatMap((name) => [`${name}L`, `${name}R`]).concat('rotor0', 'rotor1', 'rotor2');
const REST = Object.fromEntries(DEFS.map(([name, ...at]) => [name, at]));
const NAMES = [...DEFS.map(([name]) => name), ...EXTRA];

export const BONE_INDEX = Object.fromEntries(NAMES.map((name, i) => [name, i]));

/** Bones keyed by name, positioned so the pelvis sits at the origin of the rig. */
export function createSkeleton() {
  const list = NAMES.map((name) => Object.assign(new THREE.Bone(), { name })), bones = Object.fromEntries(list.map((bone) => [bone.name, bone]));
  const skeleton = new THREE.Skeleton(list, list.map(() => new THREE.Matrix4()));
  rigUp(bones, skeleton);
  return { bones, skeleton };
}

/** Puts every bone where an outfit has it at rest. rig: { name: [parent, x, y, z] }, for what differs from the plain body. */
export function rigUp(bones, skeleton, rig = {}) {
  const other = (name) => name.replace(/L$/, 'R'), rest = { ...REST };
  for (const [name, [parent, x, y, z]] of Object.entries(rig)) {
    rest[name] = [parent, x, y, z];
    if (name.endsWith('L')) rest[other(name)] = [other(parent), -x, y, z];
  }
  NAMES.forEach((name, i) => {
    const bone = bones[name], [parent, x, y, z] = rest[name] ?? [];
    bone.rotation.set(0, 0, 0);
    bone.scale.set(1, 1, 1);
    // What this outfit does not have hangs nowhere, so nobody works out where it is.
    if (!rest[name]) { bone.removeFromParent(); bone.matrixWorld.identity(); skeleton.boneInverses[i].identity(); return; }
    skeleton.boneInverses[i].makeTranslation(-x, -y, -z);
    if (parent) { const [, px, py, pz] = rest[parent]; bone.position.set(x - px, y - py, z - pz); if (bone.parent !== bones[parent]) bones[parent].add(bone); }
    else bone.position.set(x, y, z);
  });
}
