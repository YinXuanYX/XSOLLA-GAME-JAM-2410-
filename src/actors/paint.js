import * as THREE from 'three';

// What a vertex belongs to. Skins dye the parts, and a racer's own colour goes on the two accents.
export const PARTS = ['shell', 'suit', 'trim', 'boots', 'metal', 'visor', 'core', 'left', 'right'];
export const PART = Object.fromEntries(PARTS.map((name, i) => [name, i]));

export const ACCENT = { L: 0xff3b4e, R: 0x2f9bff };
// Dyed cloth is deeper than the painted metal, so sunlight does not bleach it to pink.
export const CLOTH = { L: 0xdc1830, R: 0x1a6fe0 };
export const SIDE = { L: PART.left, R: PART.right };

// [part, colour, roughness, metalness, glow]. Part and colour may each be fn(v).
export const PAINT = {
  cream: [PART.shell, 0xe9dcc3, 0.78, 0],
  ivory: [PART.shell, 0xf4ecdc, 0.7, 0],
  sand: [PART.shell, 0xbfa988, 0.82, 0],
  slate: [PART.suit, 0x36434f, 0.8, 0],
  slateLight: [PART.suit, 0x4b5b6e, 0.62, 0.1],
  boot: [PART.boots, 0x27303a, 0.55, 0],
  rubber: [PART.boots, 0x14181e, 0.9, 0],
  leather: [PART.trim, 0x6d4026, 0.55, 0],
  leatherDark: [PART.trim, 0x432b1d, 0.6, 0],
  leatherLight: [PART.trim, 0x86552f, 0.5, 0],
  bronze: [PART.metal, 0xc68a4a, 0.32, 0.9],
  steel: [PART.metal, 0x8d99a8, 0.3, 0.9],
  visor: [PART.visor, 0x9a4a08, 0.05, 0, 0.55],
  core: [PART.core, 0xffb45a, 0.4, 0, 2.4],
};
export const colour = (name) => new THREE.Color(PAINT[name][1]);
export const accent = (side, scale = 1, rough = 0.38, metal = 0.15, glow = 0) =>
  [SIDE[side], new THREE.Color(ACCENT[side]).multiplyScalar(scale), rough, metal, glow];
