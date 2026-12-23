import { BufferAttribute, BufferGeometry, Matrix4, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prefab, registerPrefab } from '../../prefabs.js';
import { rockArch } from '../../shapes.js';
import * as M from './mountain.js';
import * as S from './shapes.js';

// Phones draw the whole course from `lite`, see lite.js, so the usual stand-in for Low is empty.
const NOTHING = { kind: 'cinderRock', geometry: new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(0), 3)) };
const plain = ({ geometry }) => { const g = geometry.index ? geometry.toNonIndexed() : geometry.clone(); return g.deleteAttribute('uv'); };
const layered = (meshes, extra) => ({ geometry: mergeGeometries(meshes.map(plain)), light: NOTHING, lite: meshes, ...extra });
// Built twice: `parts` lists the layers, and the plain version of them is what you collide with.
const forged = (parts, extra = {}) => ({ ...layered(S.plainly(parts), extra), meshes: parts() });
const both = (build) => () => { const { stone, iron } = build(); return [{ kind: 'forgeStone', geometry: stone }, { kind: 'forgeIron', geometry: iron }]; };
const metal = (build) => () => [{ kind: 'forgeIron', geometry: build() }];
const rock = (kind, geometry, extra = {}, grain = 1.5, simple = 6.5) => ({
  meshes: [{ kind, geometry }], geometry: S.coarsen(geometry, grain), light: NOTHING, lite: [{ kind, geometry: S.coarsen(geometry, simple) }], ...extra,
});

const ROCK = { clearance: 15 }, COLUMNS = { clearance: 17 };
// Lava runs off the rim on both sides of you and falls all the way down with you.
const RIM_FALLS = [{ at: [-43, -7, -26], dir: [-0.35, 0, -1], width: 15, thick: 2.6, speed: 5.5 }, { at: [47, -10, -16], dir: [0.45, 0, -1], width: 9, thick: 2, speed: 4.5 }];
const spires = (o) => () => rock('cinderRock', S.spires(o), ROCK);
const RECIPES = {
  cinderPad: () => forged(() => { const { stone, iron, rock: base } = S.dais({}); return [{ kind: 'forgeStone', geometry: stone }, { kind: 'forgeIron', geometry: iron }, { kind: 'cinderRock', geometry: base }]; }),
  forgeGate: () => forged(both(() => S.forgeGate({}))),
  pillar1: () => forged(both(() => S.pillar({ seed: 1, height: 74 }))),
  pillar2: () => forged(both(() => S.pillar({ seed: 2, height: 58, broken: 5 }))),
  pillar3: () => forged(both(() => S.pillar({ seed: 4, height: 34, broken: 6 }))),
  pillar4: () => forged(both(() => S.pillar({ seed: 7, height: 74, broken: 2 }))),
  gallows: () => forged(both(() => S.gallows({}))),
  aqueduct: () => forged(() => { const { stone, lava } = S.aqueduct({}); return [{ kind: 'forgeStone', geometry: stone }, { kind: 'lavaRun', geometry: lava }]; }, { falls: S.AQUEDUCT_FALLS }),
  crucible: () => forged(() => { const { iron, lava } = S.crucible({}); return [{ kind: 'forgeIron', geometry: iron }, { kind: 'lavaRun', geometry: lava }]; }, { falls: S.plainly(() => S.crucible({})).falls }),
  chainSpan: () => forged(metal(() => S.chainSpan({}))),
  chainSlant: () => forged(metal(() => S.chainSpan({ drop: 10, lift: 8 }))),
  chainHang: () => forged(metal(() => S.chainHang({})), { clearance: 11 }),
  ruin1: () => forged(both(() => S.ruin({ seed: 1 })), { clearance: 12 }),
  ruin2: () => forged(both(() => S.ruin({ seed: 4, length: 26, w: 13 })), { clearance: 12 }),
  beacon: () => forged(both(() => S.beacon())),
  cog: () => forged(metal(() => S.cog({})), { clearance: 14 }),
  anvil: () => forged(metal(() => S.anvil({}))),
  hammer: () => forged(metal(() => S.hammer({}))),
  blade: () => forged(() => [{ kind: 'hotIron', geometry: S.blade({}) }]),
  ribcage: () => forged(() => [{ kind: 'oldBone', geometry: S.ribcage({}) }]),
  helm: () => forged(() => { const { iron, lava } = S.helm({}); return [{ kind: 'forgeIron', geometry: iron }, { kind: 'lavaRun', geometry: lava }]; }, { falls: S.HELM_FALLS }),
  gauntlet: () => forged(metal(() => S.gauntlet())),
  furnace1: () => forged(both(() => S.stack({ seed: 1 }))),
  furnace2: () => forged(both(() => S.stack({ seed: 2, tall: 150, radius: 15, broken: 9 }))),
  greatChain: () => forged(metal(() => S.greatChain())),
  anvilRock: () => rock('cinderRock', S.mesa({ seed: 5, radius: 104, depth: 66, squash: 0.62, rows: 14, flare: 0.3 }), {}, 2, 9),
  cinderRidge: () => rock('cinderRock', S.mesa({ seed: 7, radius: 112, depth: 74, squash: 0.30, rows: 30, flare: 0.26, step: 3.6, columns: 9, ragged: 1.9 }), ROCK, 2, 7),
  // The ledge the race starts from: the corner of the crater's rim, standing in the lake.
  rimRock: () => rock('cinderRock', S.mesa({ seed: 9, radius: 46, depth: 212, squash: 0.9, rows: 40, flare: 0.24, step: 4.6, ragged: 1.2 }), { falls: RIM_FALLS }, 2, 8),
  shelf: () => rock('cinderRock', S.mesa({ seed: 2, radius: 46, depth: 74, squash: 0.8 }), ROCK, 2, 5),
  fang1: spires({ seed: 1, radius: 15, height: 78, satellites: 5 }),
  fang2: spires({ seed: 2, radius: 19, height: 116, satellites: 5, lean: 0.12 }),
  fang3: spires({ seed: 3, radius: 12, height: 46, satellites: 6, taper: 1 }),
  fang4: spires({ seed: 6, radius: 25, height: 170, satellites: 6, lean: 0.09, taper: 0.7 }),
  ...Object.fromEntries([1, 2, 3].map((seed) => [`raft${seed}`, () => rock('cinderRock', S.slabs({ seed, count: 6 + seed, size: 8 + seed * 1.5, spread: 9 + seed * 2 }), { clearance: 10 }, 1, 2.2)])),
  scree1: () => rock('cinderRock', S.scree({ seed: 1 }), {}, 0.6, 1.6),
  rockArch1: () => rock('cinderRock', rockArch({ seed: 12, span: 66, rise: 44, thick: 12 }), {}, 1.5, 5.5),
  organ1: () => rock('cinderColumns', S.columns({ seed: 1, radius: 17, height: 58 }), COLUMNS, 0.5, 3.4),
  organ2: () => rock('cinderColumns', S.columns({ seed: 2, radius: 22, height: 86, dome: 0.5, step: 9 }), COLUMNS, 0.5, 3.4),
  organ3: () => rock('cinderColumns', S.columns({ seed: 3, radius: 14, height: 30, dome: 0.4, step: 5 }), COLUMNS, 0.5, 3.4),
};
for (const [name, build] of Object.entries(RECIPES)) registerPrefab(name, build);

// The mountain in pieces. Decor draws the skin and the face, because they have to be seen from the start line. What is
// here is what you bump into and can hook.
const shell = (geometry) => ({ meshes: [], geometry, light: NOTHING, lite: [] });
// `veils`: { x, z, y } where lava falls from the throat's roof.
export function registerMountain(veils) {
  registerPrefab('mountainSkin', () => shell(M.skin({ across: 44, step: 14, rough: 0 })));
  registerPrefab('mountainFace', () => ({ ...shell(mergeGeometries([M.face(5), M.teeth(5, 3)].map((geometry) => plain({ geometry })))), falls: M.TEARS }));
  registerPrefab('throat', () => rock('lavaTube', S.tube({ seed: 3, points: M.throat(), radius: 30, flare: [0.42, 0] }), { falls: veils.flatMap(({ x, y, z }) => [[-4.6, 5.2, 0], [0.4, 3.4, 1.8], [4.4, 4.4, -1.2]].map(([side, width, back]) => ({ at: [x + side, y + 32, z + back], dir: [side * 0.02, 0, -1], width, thick: 1.5, speed: 0.6 }))) }, 1.6, 7.5));
  registerPrefab('bottle', () => { const solid = M.bottle({ segs: 28, rows: 40, rough: 0.8 }); return { meshes: [{ kind: 'lavaTube', geometry: M.bottle() }], geometry: solid, light: NOTHING, lite: [{ kind: 'lavaTube', geometry: M.bottle({ segs: 34, rows: 40 }) }] }; });
}

// Rock far off to the sides, too far to reach.
export const farRocks = (list) => list.map(([name, x, y, z, scale]) => ({ prefab: prefab(name), matrix: new Matrix4().makeRotationY(z * 0.7).scale(new Vector3(scale, scale, scale)).setPosition(x, y, z) }));
