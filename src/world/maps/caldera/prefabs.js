import { registerPrefab } from '../../prefabs.js';
import { rockArch } from '../../shapes.js';
import * as S from './shapes.js';

const solid = (kind, geometry, extra = {}) => ({ meshes: [{ kind, geometry }], geometry, ...extra });
const layered = (meshes, extra = {}) => ({ meshes, geometry: S.pack(meshes.map((m) => m.geometry.clone())), ...extra });
const forged = ({ stone, iron, ...rest }, extra = {}) => layered([{ kind: 'forgeStone', geometry: stone }, { kind: 'forgeIron', geometry: iron }], { coarse: 1.5, ...rest, ...extra });

const ROCK = { coarse: 3, clearance: 15 };
const RECIPES = {
  cinderPad: () => {
    const { stone, iron, rock } = S.dais({});
    return layered([{ kind: 'forgeStone', geometry: stone }, { kind: 'forgeIron', geometry: iron }, { kind: 'cinderRock', geometry: rock }], { coarse: 1.2 });
  },
  forgeGate: () => forged(S.forgeGate({})),
  pillar1: () => forged(S.pillar({ seed: 1, height: 74 })),
  pillar2: () => forged(S.pillar({ seed: 2, height: 58, broken: 5 })),
  pillar3: () => forged(S.pillar({ seed: 4, height: 34, broken: 6 })),
  aqueduct: () => {
    const { stone, lava, falls } = S.aqueduct({});
    return layered([{ kind: 'forgeStone', geometry: stone }, { kind: 'lavaRun', geometry: lava }], { coarse: 1.4, falls });
  },
  crucible: () => {
    const { iron, lava, falls } = S.crucible({});
    return layered([{ kind: 'forgeIron', geometry: iron }, { kind: 'lavaRun', geometry: lava }], { coarse: 1.4, falls });
  },
  gallows: () => forged(S.gallows({})),
  chainSpan: () => solid('forgeIron', S.chainSpan({}), { coarse: 0.9 }),
  chainSlant: () => solid('forgeIron', S.chainSpan({ drop: 9, lift: 26 }), { coarse: 0.9 }),
  chainHang: () => solid('forgeIron', S.chainHang({}), { coarse: 0.9, clearance: 11 }),
  cog: () => solid('forgeIron', S.cog({}), { coarse: 1.4, clearance: 14 }),
  anvil: () => solid('forgeIron', S.anvil({})),
  blade: () => solid('hotIron', S.blade({})),
  hammer: () => solid('forgeIron', S.hammer({}), { coarse: 1.4 }),
  anvilRock: () => solid('cinderRock', S.mesa({ seed: 5, radius: 104, depth: 66, squash: 0.62, rows: 14, flare: 0.3 }), { coarse: 3.4 }),
  ridge: () => solid('cinderRock', S.mesa({ seed: 7, radius: 112, depth: 74, squash: 0.30, rows: 30, flare: 0.16, step: 3.6 }), ROCK),
  shelf: () => solid('cinderRock', S.mesa({ seed: 2, radius: 46, depth: 74, squash: 0.8 }), ROCK),
  fang1: () => solid('cinderRock', S.spires({ seed: 1, radius: 15, height: 78, satellites: 5 }), ROCK),
  fang2: () => solid('cinderRock', S.spires({ seed: 2, radius: 19, height: 116, satellites: 5, lean: 0.12 }), ROCK),
  fang3: () => solid('cinderRock', S.spires({ seed: 3, radius: 12, height: 46, satellites: 6, taper: 1 }), ROCK),
  fang4: () => solid('cinderRock', S.spires({ seed: 6, radius: 25, height: 170, satellites: 6, lean: 0.09, taper: 0.7 }), ROCK),
  ...Object.fromEntries([1, 2, 3].map((seed) => [`raft${seed}`, () => solid('cinderRock', S.slabs({ seed, count: 6 + seed, size: 8 + seed * 1.5, spread: 9 + seed * 2 }), { coarse: 1.8, clearance: 10 })])),
  scree1: () => solid('cinderRock', S.scree({ seed: 1 }), { coarse: 1.6 }),
  scree2: () => solid('cinderRock', S.scree({ seed: 2, count: 30, radius: 10, size: 3.4 }), { coarse: 1.6 }),
  rockArch1: () => solid('cinderRock', rockArch({ seed: 12, span: 66, rise: 44, thick: 12 }), { coarse: 2.6 }),
  rockArch2: () => solid('cinderRock', rockArch({ seed: 17, span: 72, rise: 36, thick: 15 }), { coarse: 2.6 }),
  organ1: () => solid('cinderColumns', S.columns({ seed: 1, radius: 17, height: 58 }), { coarse: 1.2, clearance: 17 }),
  organ2: () => solid('cinderColumns', S.columns({ seed: 2, radius: 22, height: 86, dome: 0.5, step: 9 }), { coarse: 1.2, clearance: 17 }),
  organ3: () => solid('cinderColumns', S.columns({ seed: 3, radius: 14, height: 30, dome: 0.4, step: 5 }), { coarse: 1.2, clearance: 17 }),
};
for (const [name, build] of Object.entries(RECIPES)) registerPrefab(name, build);

// `at` is how far along the tube a skylight opens, `turn` where on the roof. Lava pours through some of them.
export const SKYLIGHTS = [{ at: 0.26, turn: 1.95, size: 13 }, { at: 0.48, turn: 1.25, size: 17 }, { at: 0.72, turn: 1.8, size: 12 }];
export function registerTube(name, points, falls) {
  registerPrefab(name, () => solid('lavaTube', S.tube({ seed: 3, points, skylights: SKYLIGHTS }), { coarse: 2.4, falls }));
}
