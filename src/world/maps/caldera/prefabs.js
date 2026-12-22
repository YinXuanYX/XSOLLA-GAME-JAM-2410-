import { BufferAttribute } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { prefab, registerPrefab } from '../../prefabs.js';
import { rockArch } from '../../shapes.js';
import * as S from './shapes.js';

// On phones a whole piece is one draw, so each corner says what it is made of.
const STUFF = { forgeStone: 0, forgeIron: 1, cinderRock: 2, cinderColumns: 3, lavaRun: 4, hotIron: 5, lavaTube: 6 };
function tagged({ kind, geometry }) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone(), n = g.attributes.position.count, was = g.attributes.uv, uv = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const x = was?.getX(i) ?? 0;
    uv[i * 2] = x > 9000 ? 4 : STUFF[kind];
    uv[i * 2 + 1] = kind === 'hotIron' ? x : 0;
  }
  return g.setAttribute('uv', new BufferAttribute(uv, 2));
}

const layered = (meshes, extra) => { const light = mergeGeometries(meshes.map(tagged)); return { geometry: light, light: { kind: 'cinderPlain', geometry: light }, ...extra }; };
// Built twice: `parts` lists the layers, and the plain version of them is what you collide with.
const forged = (parts, extra = {}) => ({ ...layered(S.plainly(parts), extra), meshes: parts() });
const both = (build) => () => { const { stone, iron } = build(); return [{ kind: 'forgeStone', geometry: stone }, { kind: 'forgeIron', geometry: iron }]; };
const metal = (build) => () => [{ kind: 'forgeIron', geometry: build() }];
const rock = (kind, geometry, extra = {}, grain = 1.5, plain = 6.5) => ({
  meshes: [{ kind, geometry }], geometry: S.coarsen(geometry, grain), light: { kind: 'cinderPlain', geometry: tagged({ kind, geometry: S.coarsen(geometry, plain) }) }, ...extra,
});

const ROCK = { coarse: 3, clearance: 15 }, COLUMNS = { coarse: 1.2, clearance: 17 };
const spires = (o) => () => rock('cinderRock', S.spires(o), ROCK);
const RECIPES = {
  cinderPad: () => forged(() => { const { stone, iron, rock: base } = S.dais({}); return [{ kind: 'forgeStone', geometry: stone }, { kind: 'forgeIron', geometry: iron }, { kind: 'cinderRock', geometry: base }]; }, { coarse: 1.2 }),
  forgeGate: () => forged(both(() => S.forgeGate({})), { coarse: 1.5 }),
  pillar1: () => forged(both(() => S.pillar({ seed: 1, height: 74 })), { coarse: 1.5 }),
  pillar2: () => forged(both(() => S.pillar({ seed: 2, height: 58, broken: 5 })), { coarse: 1.5 }),
  pillar3: () => forged(both(() => S.pillar({ seed: 4, height: 34, broken: 6 })), { coarse: 1.5 }),
  pillar4: () => forged(both(() => S.pillar({ seed: 7, height: 74, broken: 2 })), { coarse: 1.5 }),
  gallows: () => forged(both(() => S.gallows({})), { coarse: 1.5 }),
  aqueduct: () => forged(() => { const { stone, lava } = S.aqueduct({}); return [{ kind: 'forgeStone', geometry: stone }, { kind: 'lavaRun', geometry: lava }]; }, { coarse: 1.4, falls: S.AQUEDUCT_FALLS }),
  crucible: () => forged(() => { const { iron, lava } = S.crucible({}); return [{ kind: 'forgeIron', geometry: iron }, { kind: 'lavaRun', geometry: lava }]; }, { coarse: 1.4, falls: S.plainly(() => S.crucible({})).falls }),
  chainSpan: () => forged(metal(() => S.chainSpan({})), { coarse: 0.9 }),
  chainSlant: () => forged(metal(() => S.chainSpan({ drop: 10, lift: 8 })), { coarse: 0.9 }),
  chainHang: () => forged(metal(() => S.chainHang({})), { coarse: 0.9, clearance: 11 }),
  cog: () => forged(metal(() => S.cog({})), { coarse: 1.4, clearance: 14 }),
  anvil: () => forged(metal(() => S.anvil({}))),
  hammer: () => forged(metal(() => S.hammer({})), { coarse: 1.4 }),
  blade: () => forged(() => [{ kind: 'hotIron', geometry: S.blade({}) }]),
  anvilRock: () => rock('cinderRock', S.mesa({ seed: 5, radius: 104, depth: 66, squash: 0.62, rows: 14, flare: 0.3 }), { coarse: 3.4 }, 2, 9),
  ridge: () => rock('cinderRock', S.mesa({ seed: 7, radius: 112, depth: 74, squash: 0.30, rows: 30, flare: 0.16, step: 3.6 }), ROCK, 2, 7),
  shelf: () => rock('cinderRock', S.mesa({ seed: 2, radius: 46, depth: 74, squash: 0.8 }), ROCK, 2, 5),
  fang1: spires({ seed: 1, radius: 15, height: 78, satellites: 5 }),
  fang2: spires({ seed: 2, radius: 19, height: 116, satellites: 5, lean: 0.12 }),
  fang3: spires({ seed: 3, radius: 12, height: 46, satellites: 6, taper: 1 }),
  fang4: spires({ seed: 6, radius: 25, height: 170, satellites: 6, lean: 0.09, taper: 0.7 }),
  ...Object.fromEntries([1, 2, 3].map((seed) => [`raft${seed}`, () => rock('cinderRock', S.slabs({ seed, count: 6 + seed, size: 8 + seed * 1.5, spread: 9 + seed * 2 }), { coarse: 1.8, clearance: 10 }, 1, 2.2)])),
  scree1: () => rock('cinderRock', S.scree({ seed: 1 }), { coarse: 1.6 }, 0.6, 1.6),
  scree2: () => rock('cinderRock', S.scree({ seed: 2, count: 30, radius: 10, size: 3.4 }), { coarse: 1.6 }, 0.6, 1.6),
  rockArch1: () => rock('cinderRock', rockArch({ seed: 12, span: 66, rise: 44, thick: 12 }), { coarse: 2.6 }, 1.5, 5.5),
  rockArch2: () => rock('cinderRock', rockArch({ seed: 17, span: 72, rise: 36, thick: 15 }), { coarse: 2.6 }, 1.5, 5.5),
  organ1: () => rock('cinderColumns', S.columns({ seed: 1, radius: 17, height: 58 }), COLUMNS, 0.5, 3.4),
  organ2: () => rock('cinderColumns', S.columns({ seed: 2, radius: 22, height: 86, dome: 0.5, step: 9 }), COLUMNS, 0.5, 3.4),
  organ3: () => rock('cinderColumns', S.columns({ seed: 3, radius: 14, height: 30, dome: 0.4, step: 5 }), COLUMNS, 0.5, 3.4),
};
for (const [name, build] of Object.entries(RECIPES)) registerPrefab(name, build);

// `at` is how far along the tube a skylight opens, `turn` where on the roof. Lava pours through some of them.
export const SKYLIGHTS = [{ at: 0.26, turn: 1.95, size: 13 }, { at: 0.48, turn: 1.25, size: 17 }, { at: 0.72, turn: 1.8, size: 12 }];
export function registerTube(name, points, falls) {
  registerPrefab(name, () => rock('lavaTube', S.tube({ seed: 3, points, skylights: SKYLIGHTS }), { coarse: 2.4, falls }, 1.6, 7.5));
}

// Rock far off to the sides, all in one piece.
export function farRocks(level, list, low) {
  return S.pack(list.map(([name, s, r, u, scale]) => {
    const g = prefab(name)[low ? 'light' : 'meshes'], source = low ? g.geometry : g[0].geometry, at = level.track.place(s, r, u);
    return S.move((low ? S.coarsen(source, 9) : source).clone(), at.x, at.y, at.z, 0, s * 0.7, 0, scale);
  }));
}
