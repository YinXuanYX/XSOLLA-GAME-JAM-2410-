import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { outfitOf } from '../net/looks.js';
import { MOODS } from '../render/atmosphere.js';
import { createBlob, setLightMaterial } from '../render/light.js';
import { crease } from '../world/shapes.js';

// The dressing room: a round stage of dark stone and brass that floats in the evening sky, a different sky for each outfit.
// Nothing of a map is there, so every skin is seen in a light that was made for it.

const PI = Math.PI;
const dir = (azimuth, elevation) => { const a = azimuth * PI / 180, e = elevation * PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };

// Colours are linear, as in MOODS. The courier looks along -Z, so the sun stands before them, to their right. The clouds
// behind them stay darker than they are.
const EVENING = {
  ...MOODS.dawn,
  sunDir: dir(48, 32), sun: [1.0, 0.86, 0.70], sunPower: 4.1, glow: [1.0, 0.46, 0.25], glowPower: 0.5,
  hemiSky: [0.46, 0.52, 0.86], hemiGround: [0.40, 0.32, 0.38], hemiPower: 0.95,
  cloudCover: 0.5, stars: 0.45, cirrus: 0.35, exposure: 1.0, saturation: 1.14, contrast: 1.10, rays: 0.3,
};
const sky = (zenith, mid, horizon, cloudLit, cloudShade, more) => ({ ...EVENING, zenith, mid, horizon, cloudLit, cloudShade, ...more });
export const SKIES = {
  courier: sky([0.022, 0.075, 0.21], [0.075, 0.165, 0.30], [0.42, 0.30, 0.29], [0.44, 0.37, 0.37], [0.095, 0.115, 0.23], { stars: 0, cirrus: 0.7 }),
  shogun: sky([0.016, 0.006, 0.020], [0.075, 0.016, 0.030], [0.36, 0.085, 0.045], [0.34, 0.095, 0.070], [0.050, 0.014, 0.032], { stars: 0.25 }),
  orbit: sky([0.001, 0.002, 0.009], [0.004, 0.011, 0.040], [0.045, 0.125, 0.30], [0.15, 0.23, 0.38], [0.012, 0.025, 0.070], { stars: 1, cirrus: 0 }),
  vanguard: sky([0.004, 0.013, 0.028], [0.013, 0.045, 0.078], [0.085, 0.20, 0.26], [0.17, 0.28, 0.33], [0.016, 0.042, 0.070], { stars: 0.35 }),
  molten: sky([0.005, 0.004, 0.006], [0.020, 0.010, 0.012], [0.20, 0.050, 0.018], [0.17, 0.062, 0.036], [0.014, 0.009, 0.013], { stars: 0, cirrus: 0, cloudCover: 0.6 }),
  astral: sky([0.004, 0.003, 0.018], [0.015, 0.010, 0.062], [0.095, 0.050, 0.19], [0.15, 0.115, 0.32], [0.016, 0.011, 0.055], { stars: 1, aurora: 0.4, cirrus: 0 }),
  drake: sky([0.004, 0.014, 0.018], [0.013, 0.044, 0.044], [0.17, 0.20, 0.115], [0.24, 0.26, 0.165], [0.020, 0.043, 0.042], { stars: 0.2 }),
  kitsune: sky([0.017, 0.011, 0.055], [0.080, 0.040, 0.115], [0.42, 0.165, 0.20], [0.44, 0.215, 0.27], [0.072, 0.038, 0.115], { stars: 0.4 }),
  clockwork: sky([0.014, 0.018, 0.042], [0.060, 0.058, 0.082], [0.40, 0.235, 0.135], [0.42, 0.28, 0.19], [0.062, 0.052, 0.078], { stars: 0.15, cirrus: 0.6 }),
  patches: sky([0.030, 0.090, 0.24], [0.125, 0.22, 0.36], [0.50, 0.32, 0.36], [0.52, 0.41, 0.43], [0.150, 0.150, 0.28], { stars: 0, cirrus: 0.8 }),
};
// Some paints are somebody else, under a sky of their own.
const NIGHT = { stars: 1, cirrus: 0 }, HAZE = { stars: 0, cirrus: 0.6 };
Object.assign(SKIES, {
  sugar: sky([0.035, 0.025, 0.123], [0.16, 0.058, 0.16], [0.42, 0.23, 0.34], [0.45, 0.21, 0.34], [0.12, 0.078, 0.17], HAZE),
  cyberneon: sky([0.002, 0.004, 0.022], [0.014, 0.008, 0.082], [0.18, 0.034, 0.20], [0.061, 0.086, 0.25], [0.012, 0.009, 0.055], NIGHT),
  abyssal: sky([0.002, 0.008, 0.024], [0.012, 0.040, 0.085], [0.027, 0.17, 0.22], [0.056, 0.20, 0.24], [0.014, 0.048, 0.089], { ...NIGHT, aurora: 0.5 }),
  obsidian: sky([0.011, 0.007, 0.022], [0.088, 0.012, 0.042], [0.26, 0.072, 0.056], [0.23, 0.088, 0.067], [0.053, 0.016, 0.023], { ...NIGHT, stars: 0.45 }),
  solaris: sky([0.016, 0.012, 0.056], [0.095, 0.018, 0.039], [0.40, 0.131, 0.052], [0.4, 0.18, 0.066], [0.105, 0.026, 0.023], HAZE),
  prismatic: sky([0.009, 0.014, 0.071], [0.059, 0.041, 0.16], [0.18, 0.28, 0.36], [0.18, 0.22, 0.38], [0.066, 0.043, 0.127], { ...NIGHT, aurora: 0.65 }),
  midnight: sky([0.004, 0.007, 0.034], [0.012, 0.024, 0.095], [0.070, 0.115, 0.29], [0.13, 0.18, 0.38], [0.014, 0.020, 0.075], NIGHT),
  cinder: sky([0.010, 0.008, 0.012], [0.045, 0.024, 0.026], [0.32, 0.110, 0.045], [0.26, 0.115, 0.075], [0.030, 0.018, 0.024], HAZE),
  frost: sky([0.018, 0.060, 0.135], [0.070, 0.16, 0.26], [0.29, 0.40, 0.48], [0.38, 0.47, 0.54], [0.080, 0.125, 0.21], HAZE),
  ranger: sky([0.010, 0.026, 0.026], [0.040, 0.070, 0.058], [0.29, 0.26, 0.145], [0.31, 0.30, 0.20], [0.040, 0.055, 0.048], HAZE),
  blossom: sky([0.042, 0.028, 0.095], [0.155, 0.080, 0.175], [0.52, 0.245, 0.30], [0.52, 0.31, 0.38], [0.110, 0.066, 0.155], HAZE),
  gilded: sky([0.018, 0.012, 0.018], [0.072, 0.042, 0.032], [0.42, 0.225, 0.075], [0.38, 0.225, 0.115], [0.050, 0.030, 0.032], HAZE),
  phantom: sky([0.001, 0.004, 0.008], [0.005, 0.018, 0.028], [0.028, 0.105, 0.125], [0.060, 0.145, 0.165], [0.006, 0.018, 0.027], NIGHT),
  'shogun-jade': sky([0.004, 0.014, 0.014], [0.014, 0.052, 0.044], [0.13, 0.225, 0.145], [0.16, 0.27, 0.205], [0.014, 0.043, 0.038], { stars: 0.25 }),
  'shogun-snow': sky([0.010, 0.030, 0.085], [0.036, 0.090, 0.175], [0.20, 0.31, 0.43], [0.31, 0.40, 0.50], [0.046, 0.080, 0.155], { stars: 0.25 }),
  'orbit-eclipse': sky([0.001, 0.001, 0.004], [0.006, 0.004, 0.010], [0.135, 0.070, 0.022], [0.14, 0.085, 0.050], [0.010, 0.008, 0.014], NIGHT),
  'orbit-mars': sky([0.020, 0.012, 0.014], [0.095, 0.046, 0.034], [0.42, 0.205, 0.115], [0.38, 0.205, 0.135], [0.070, 0.036, 0.034], { stars: 0.35 }),
  'vanguard-arctic': sky([0.010, 0.032, 0.080], [0.036, 0.094, 0.175], [0.23, 0.33, 0.42], [0.33, 0.42, 0.50], [0.046, 0.084, 0.150], HAZE),
  'vanguard-stealth': sky([0.005, 0.002, 0.010], [0.022, 0.007, 0.030], [0.17, 0.028, 0.060], [0.15, 0.042, 0.085], [0.016, 0.007, 0.024], { stars: 0.5 }),
  'molten-soul': sky([0.003, 0.004, 0.012], [0.009, 0.013, 0.036], [0.030, 0.105, 0.18], [0.052, 0.110, 0.185], [0.008, 0.013, 0.030], { stars: 0.4, cirrus: 0, cloudCover: 0.6 }),
  'molten-venom': sky([0.003, 0.007, 0.004], [0.011, 0.024, 0.011], [0.105, 0.165, 0.026], [0.105, 0.150, 0.042], [0.010, 0.021, 0.011], { stars: 0, cirrus: 0, cloudCover: 0.6 }),
  'astral-aurora': sky([0.002, 0.009, 0.018], [0.007, 0.036, 0.052], [0.046, 0.165, 0.17], [0.075, 0.215, 0.235], [0.007, 0.032, 0.048], { ...NIGHT, aurora: 0.8 }),
  'astral-solar': sky([0.009, 0.002, 0.006], [0.040, 0.009, 0.014], [0.28, 0.075, 0.032], [0.26, 0.090, 0.058], [0.030, 0.009, 0.017], NIGHT),
  'drake-ruby': sky([0.010, 0.003, 0.006], [0.045, 0.011, 0.016], [0.28, 0.090, 0.040], [0.25, 0.095, 0.060], [0.034, 0.012, 0.019], { stars: 0.2 }),
  'drake-ivory': sky([0.010, 0.024, 0.052], [0.042, 0.078, 0.120], [0.27, 0.31, 0.33], [0.36, 0.39, 0.41], [0.052, 0.072, 0.108], HAZE),
  'kitsune-night': sky([0.004, 0.003, 0.022], [0.016, 0.011, 0.070], [0.105, 0.060, 0.235], [0.155, 0.110, 0.34], [0.016, 0.012, 0.060], NIGHT),
  'kitsune-sakura': sky([0.048, 0.040, 0.105], [0.185, 0.115, 0.200], [0.60, 0.330, 0.360], [0.60, 0.40, 0.44], [0.145, 0.096, 0.185], HAZE),
  'clockwork-ruby': sky([0.014, 0.004, 0.012], [0.066, 0.017, 0.030], [0.39, 0.135, 0.080], [0.34, 0.135, 0.105], [0.050, 0.017, 0.031], HAZE),
  'clockwork-onyx': sky([0.005, 0.004, 0.008], [0.024, 0.016, 0.026], [0.25, 0.120, 0.105], [0.22, 0.125, 0.125], [0.024, 0.016, 0.026], { stars: 0.4 }),
  'patches-panda': sky([0.014, 0.046, 0.050], [0.058, 0.125, 0.105], [0.35, 0.40, 0.29], [0.42, 0.46, 0.37], [0.070, 0.105, 0.098], HAZE),
  'patches-bubblegum': sky([0.050, 0.044, 0.180], [0.185, 0.110, 0.300], [0.62, 0.290, 0.430], [0.60, 0.38, 0.52], [0.160, 0.110, 0.250], HAZE),
});

const STONE = [0.060, 0.066, 0.092], DARK = [0.030, 0.034, 0.052], BRASS = [1.0, 0.56, 0.17];
const RADIUS = 1.5, HIGH = 0.012;   // how far the inlays stand out, so that they never flicker
export const TOP = -1;              // the stage lies this far below the middle of whoever stands on it

const paint = (g, color) => {
  const { position: p } = g.attributes, pick = typeof color === 'function' ? color : () => color;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => pick(p.getX(i), p.getY(i), p.getZ(i))).flat(), 3));
  for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name);
  return g.index ? g.toNonIndexed() : g;
};
const ring = (inner, outer, seg = 96) => new THREE.LatheGeometry([[inner, 0], [inner, HIGH], [outer, HIGH], [outer, 0]].map(([x, y]) => new THREE.Vector2(x, y)).reverse(), seg);

// A wind rose of brass, half of each ray a little lower so that it catches the light.
function rose() {
  const parts = [];
  for (let i = 0; i < 16; i++) {
    const long = i % 4 === 0 ? 0.98 : i % 2 === 0 ? 0.74 : 0.5, wide = i % 2 ? 0.045 : 0.075, turn = (i / 16) * PI * 2, back = 0.2;
    for (const side of [-1, 1]) {
      const g = new THREE.BufferGeometry(), at = [[0, HIGH, -long], [0, HIGH, -0.12], [side * wide, HIGH * 0.4, -back]];
      g.setAttribute('position', new THREE.Float32BufferAttribute((side > 0 ? at : [at[0], at[2], at[1]]).flat(), 3));
      g.computeVertexNormals();
      parts.push(g.rotateY(turn));
    }
  }
  return parts;
}

function stage() {
  const body = [[0, 0], [RADIUS - 0.10, 0], [RADIUS - 0.07, -0.012], [RADIUS - 0.07, -0.05], [RADIUS, -0.062], [RADIUS, -0.105], [RADIUS - 0.09, -0.12], [RADIUS - 0.09, -0.20], [RADIUS - 0.04, -0.215], [RADIUS - 0.04, -0.25],
    [RADIUS - 0.42, -0.36], [0.62, -0.62], [0.34, -0.98], [0.17, -1.34], [0.21, -1.40], [0.17, -1.46], [0, -1.95]].reverse();
  const parts = [paint(crease(new THREE.LatheGeometry(body.map(([x, y]) => new THREE.Vector2(x, y)), 96), 0.4), (x, y, z) => {
    const r = Math.hypot(x, z);
    return (y < -0.055 && y > -0.11) || (y < -0.21 && y > -0.255) || (y < -1.33 && y > -1.47) ? BRASS : y > -0.02 && r < RADIUS ? STONE : DARK;
  })];
  for (const [inner, outer] of [[1.30, 1.315], [1.05, 1.085], [0.30, 0.315]]) parts.push(paint(ring(inner, outer), BRASS));
  for (const ray of rose()) parts.push(paint(ray, BRASS));
  for (let i = 0; i < 48; i++) parts.push(paint(new THREE.BoxGeometry(0.008, HIGH, i % 3 ? 0.05 : 0.10).translate(0, HIGH / 2, -(i % 3 ? 1.265 : 1.24)).rotateY((i / 48) * PI * 2), BRASS));
  return mergeGeometries(parts);
}

// Big soft lamps that only polished things see, so that gold is gold under a dark sky too. The first hangs before the
// courier, over the camera, the second fills what faces it, and the others draw a bright line down either side.
const lamp = ([w, h], [x, y, z], color) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(...color), side: THREE.DoubleSide, fog: false, toneMapped: false }));
  mesh.position.set(x, y, z);
  mesh.lookAt(0, 0, 0);
  return mesh;
};

export class Room {
  constructor() {
    this.root = new THREE.Group();
    this.lamps = new THREE.Group().add(lamp([9, 5], [-3, 8, -9], [2.6, 2.4, 2.15]), lamp([9, 8], [6, 1, -10], [0.85, 0.80, 0.74]), lamp([2.2, 9], [11, 2, -4], [2.6, 2.1, 1.7]), lamp([2.2, 9], [-11, 2, -1], [1.7, 2.1, 2.7]), lamp([2.4, 7], [7, 3, 10], [2.0, 2.2, 2.6]));
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.24, metalness: 0 });
    material.onBeforeCompile = (shader) => {
      // Brass is the only saturated colour on it, so the metal follows the paint.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <metalnessmap_fragment>', 'float brass = smoothstep(0.55, 0.75, (vColor.r - vColor.b) / max(vColor.r, 0.01)); float metalnessFactor = brass;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;');
    };
    this.stage = new THREE.Mesh(stage(), material);
    this.stage.receiveShadow = this.stage.castShadow = true;
    // A groove full of light runs round the rim, in the colour of whoever stands there.
    this.light = new THREE.Mesh(new THREE.TorusGeometry(RADIUS - 0.17, 0.007, 6, 120).rotateX(PI / 2).translate(0, 0.004, 0), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
    this.root.add(this.stage, this.light);
    this.root.visible = false;
  }

  // Without real shadows a soft one lies under the feet.
  setQuality(q) {
    setLightMaterial(this.stage, q);
    if (q.shadow === 0 && !this.blob) this.root.add(this.blob = createBlob());
    if (this.blob) { this.blob.visible = q.shadow === 0; this.blob.position.y = HIGH * 1.5; }
  }

  /** Puts the stage under somebody whose middle is at `position`. */
  place(position) { this.root.position.copy(position).y += TOP; this.root.updateMatrixWorld(true); }
  glow(color, power) { this.light.material.color.copy(color).multiplyScalar(power); }
}

/** The sky behind whoever wears this skin. */
export const skyOf = (skin) => SKIES[skin] ?? SKIES[outfitOf(skin)];
