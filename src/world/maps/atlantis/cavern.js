import { BufferGeometry, Float32BufferAttribute, Vector3 } from 'three';
import { noise3, rng, smoothstep } from '../../../core/noise.js';
import { registerPrefab } from '../../prefabs.js';

// Adjacent sections sample the very same rings. Keep collision, light and
// fishing for hook points on one surface, even at the flared ends.
export const MOUTH = 1440, EXIT = 2622;
const SECTIONS = 10, ROWS = 24, SIDES = 64;
const TAU = Math.PI * 2;

function section(track, part) {
  const random = rng(1806 + part), pos = [], traits = [], triangles = [];
  const vertex = (p, crystal, height, glow) => {
    pos.push(p.x, p.y, p.z);
    traits.push(crystal, height, glow);
    return pos.length / 3 - 1;
  };
  const flowers = [];
  for (let row = 0; row <= ROWS; row++) {
    const t = (part + row / ROWS) / SECTIONS;
    const s = MOUTH + (EXIT - MOUTH) * t, center = track.place(s, 0, 6);
    const right = track.right(s), forward = track.tangent(s);
    const up = right.clone().cross(forward).normalize();
    const lip = 1 - smoothstep(0, 0.034, Math.min(t, 1 - t));
    const room = Math.sin(t * TAU * 3.3 - 1);
    for (let col = 0; col < SIDES; col++) {
      const a = TAU * col / SIDES, x = Math.cos(a), y = Math.sin(a);
      const fold = noise3(x * 1.7, y * 1.7, s * 0.013);
      const ridge = noise3(x * 6.5, y * 8.4, s * 0.057);
      const r = Math.max(44, 55 + room * 9 + fold * 19 + ridge * 7 + 4 * Math.sin(a * 3 + s * 0.029));
      const wall = r + lip * (64 + 29 * fold);
      const offset = right.clone().multiplyScalar(x).addScaledVector(up, y);
      const p = center.clone().addScaledVector(offset, wall).addScaledVector(forward, lip * 8 * ridge);
      const i = vertex(p, 0, ridge + fold, 0);
      if (row) {
        const j = col + 1 === SIDES ? i - SIDES + 1 : i + 1;
        triangles.push(i - SIDES, j - SIDES, i, i, j - SIDES, j);
      }
      if (row && row < ROWS && !lip && random() < 0.011) {
        flowers.push({ base: p, inward: offset.negate(), tangent: forward, size: Math.min(r - 32, random.range(8, 24)) });
      }
    }
  }

  // Prismatic outcrops in fans, with a wash of coloured light on the rock.
  const rockCount = pos.length, tmp = new Vector3();
  for (const { base, inward, tangent, size } of flowers) {
    const side = tangent.clone().cross(inward);
    for (let i = 0; i < rockCount; i += 3) {
      const d = tmp.fromArray(pos, i).distanceToSquared(base);
      // Fade the spill before a section boundary, where both copies of a
      // shared ring must retain the same colour.
      const row = Math.floor(i / (3 * SIDES));
      traits[i + 2] += Math.exp(-d / (size * size * 0.54)) * smoothstep(0, 3, Math.min(row, ROWS - row));
    }
    for (let k = -3; k <= 3; k++) {
      const axis = inward.clone().addScaledVector(side, k * 0.31).addScaledVector(tangent, random.range(-0.57, 0.57)).normalize();
      const h = size * (1 - Math.abs(k) * 0.16) * random.range(0.78, 1);
      const w = h * random.range(0.115, 0.2);
      const start = base.clone().addScaledVector(inward, -2).addScaledVector(side, k * 1.25);
      const u = axis.clone().cross(tangent).normalize(), v = axis.clone().cross(u);
      const tip = vertex(start.clone().addScaledVector(axis, h + 2), 1, 1, 0);
      for (let n = 0; n < 6; n++) {
        const angle = n * TAU / 6;
        const rib = u.clone().multiplyScalar(Math.cos(angle) * w).addScaledVector(v, Math.sin(angle) * w);
        const i = vertex(start.clone().add(rib), 1, 0, 0);
        vertex(start.clone().addScaledVector(rib, 0.79).addScaledVector(axis, h * 0.76 + 2), 1, 0.76, 0);
        const j = n === 5 ? tip + 1 : i + 2;
        triangles.push(i, j, i + 1, i + 1, j, j + 1, i + 1, j + 1, tip);
      }
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(pos, 3));
  geometry.setAttribute('aMineral', new Float32BufferAttribute(traits, 3));
  geometry.setIndex(triangles);
  geometry.computeVertexNormals();
  for (const row of [0, ROWS]) {
    const t = (part + row / ROWS) / SECTIONS, s = MOUTH + (EXIT - MOUTH) * t;
    const center = track.place(s, 0, 6);
    for (let i = row * SIDES; i < (row + 1) * SIDES; i++) {
      tmp.fromArray(pos, i * 3).sub(center).normalize().negate();
      geometry.attributes.normal.setXYZ(i, tmp.x, tmp.y, tmp.z);
    }
  }
  // Drawn in Caves with one shader shared between the rock and inclusions.
  return { geometry, meshes: [], cavern: true };
}

export function caveProps(track) {
  return Array.from({ length: SECTIONS }, (_, i) => {
    const name = 'atlantisGeode' + i;
    registerPrefab(name, () => section(track, i));
    const s = MOUTH + (EXIT - MOUTH) * (i + 0.5) / SECTIONS;
    return [name, s, 0, 0, { world: [0, 0, 0], fixed: true }];
  });
}
