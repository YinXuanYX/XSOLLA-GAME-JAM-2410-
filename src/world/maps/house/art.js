import * as THREE from 'three';
import { DRAWINGS } from './art.names.js';

// What hangs in the frames and lies on the rug: a sheet of sixteen pictures. The first nine are the other maps of the
// game, the rest somebody drew with crayons.
const CELL = 256, SIDE = 4, MAPS = [1, 2, 3, 5, 6, 7, 8, 9];

// A crayon goes over the paper a few times and never quite in the same place.
function crayon(g, colour, wide, points, { closed = false, times = 3 } = {}) {
  g.strokeStyle = colour; g.lineCap = g.lineJoin = 'round';
  for (let k = 0; k < times; k++) {
    g.globalAlpha = 0.42; g.lineWidth = wide * (0.6 + 0.25 * k); g.beginPath();
    points.forEach(([x, y], i) => { const a = Math.sin(i * 12.9 + k * 7.1) * wide * 0.5, b = Math.cos(i * 7.3 + k * 3.3) * wide * 0.5; i ? g.lineTo(x + a, y + b) : g.moveTo(x + a, y + b); });
    if (closed) g.closePath(); g.stroke();
  }
  g.globalAlpha = 1;
}
const round = (x, y, r, n = 18, s = 1) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [x + Math.cos(a) * r * (1 + 0.06 * Math.sin(i * 2.7)), y + Math.sin(a) * r * s]; });
const fill = (g, colour, x, y, w, h, lines = 14) => crayon(g, colour, h / lines * 1.5, Array.from({ length: lines * 2 }, (_, i) => [i % 4 < 2 ? x : x + w, y + (Math.floor((i + 1) / 2) / lines) * h]), { times: 2 });
const DRAW = {
  // The house with the sun over it, and smoke.
  house(g) { fill(g, '#7fc4e8', 8, 8, 240, 60, 7); crayon(g, '#f2b01e', 9, round(208, 46, 20), { closed: true }); for (let i = 0; i < 9; i++) { const a = i * 0.7; crayon(g, '#f2b01e', 5, [[208 + Math.cos(a) * 28, 46 + Math.sin(a) * 28], [208 + Math.cos(a) * 42, 46 + Math.sin(a) * 42]]); } fill(g, '#c9543a', 62, 116, 112, 92, 8); crayon(g, '#7a2f1e', 6, [[62, 116], [174, 116], [174, 208], [62, 208]], { closed: true }); crayon(g, '#3a4a9a', 9, [[48, 120], [118, 62], [188, 120]], { closed: true }); crayon(g, '#4a2a18', 6, [[104, 208], [104, 164], [132, 164], [132, 208]]); for (const x of [72, 144]) crayon(g, '#f7e27a', 6, [[x, 134], [x + 20, 134], [x + 20, 154], [x, 154]], { closed: true }); fill(g, '#4f9a3a', 8, 210, 240, 38, 4); crayon(g, '#8a8a8a', 6, [[152, 70], [160, 52], [148, 40], [162, 26], [150, 14]]); },
  // Somebody with a red and a blue rope, going very fast.
  flyer(g) { crayon(g, '#444', 7, round(128, 96, 17), { closed: true }); crayon(g, '#30486f', 9, [[128, 114], [120, 162]]); crayon(g, '#30486f', 8, [[120, 162], [88, 190], [66, 196]]); crayon(g, '#30486f', 8, [[120, 162], [104, 202], [84, 222]]); crayon(g, '#444', 7, [[126, 126], [92, 104], [78, 84]]); crayon(g, '#444', 7, [[126, 126], [164, 104], [178, 82]]); crayon(g, '#e2333f', 5, [[78, 84], [44, 34], [30, 12]]); crayon(g, '#2f7fe0', 5, [[178, 82], [214, 34], [230, 10]]); crayon(g, '#e2333f', 9, [[122, 116], [90, 132], [64, 126], [30, 146], [12, 138]]); for (const y of [60, 170, 214]) crayon(g, '#9ac7e8', 4, [[8, y], [58, y + 4]]); crayon(g, '#f2b01e', 6, round(204, 190, 24), { closed: true }); },
  cat(g) { fill(g, '#e0923a', 74, 130, 104, 80, 7); crayon(g, '#8a4a16', 7, round(126, 168, 56, 18, 0.8), { closed: true }); crayon(g, '#8a4a16', 7, round(126, 92, 40, 16, 0.88), { closed: true }); crayon(g, '#8a4a16', 7, [[92, 74], [92, 34], [116, 56]]); crayon(g, '#8a4a16', 7, [[138, 56], [162, 34], [160, 74]]); for (const x of [110, 142]) crayon(g, '#2a7a3a', 7, round(x, 88, 6, 8), { closed: true }); crayon(g, '#d05a6a', 5, [[122, 102], [130, 102], [126, 108]], { closed: true }); for (const s of [-1, 1]) for (const y of [100, 108]) crayon(g, '#555', 3, [[126 + s * 12, y], [126 + s * 58, y - 6 + (y - 100)]]); crayon(g, '#8a4a16', 8, [[178, 186], [214, 172], [222, 138], [204, 128]]); crayon(g, '#333', 5, [[36, 238], [52, 226], [40, 226], [58, 238]]); },
  rocket(g) { fill(g, '#22306a', 8, 8, 240, 240, 18); crayon(g, '#e8e2d0', 9, [[128, 44], [154, 92], [154, 176], [102, 176], [102, 92]], { closed: true }); crayon(g, '#e2333f', 9, [[102, 146], [78, 190], [102, 176]], { closed: true }); crayon(g, '#e2333f', 9, [[154, 146], [178, 190], [154, 176]], { closed: true }); crayon(g, '#f2b01e', 10, [[112, 184], [120, 226], [128, 192], [136, 230], [144, 184]]); crayon(g, '#7fc4e8', 7, round(128, 108, 13, 12), { closed: true }); for (const [x, y] of [[40, 50], [206, 40], [60, 210], [212, 206], [196, 118], [44, 130]]) crayon(g, '#f7e27a', 4, [[x - 7, y], [x + 7, y], [x, y - 7], [x, y + 7]]); },
  // A shopping list held by a magnet. Nobody has bought the cheese.
  note(g) { g.fillStyle = '#f6e27c'; g.fillRect(0, 0, CELL, CELL); g.fillStyle = '#2b3a6b'; g.font = 'italic 34px Georgia, serif'; ['milk', 'bread', 'marbles', 'cheese!!'].forEach((w, i) => { g.fillText(`- ${w}`, 34, 66 + i * 50); }); crayon(g, '#2b3a6b', 4, [[52, 156], [180, 150]]); crayon(g, '#2b3a6b', 4, [[52, 56], [122, 52]]); },
};

// The sheet before anything is on it. `cell` is how many texels a picture has along each side.
const at = (n) => [(n % SIDE) * CELL, Math.floor(n / SIDE) * CELL];
export function blankSheet(cell = CELL) {
  const c = document.createElement('canvas'); c.width = c.height = cell * SIDE;
  const g = c.getContext('2d'), texture = new THREE.CanvasTexture(c);
  Object.assign(texture, { flipY: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  g.scale(cell / CELL, cell / CELL); g.fillStyle = '#efe8d6'; g.fillRect(0, 0, CELL * SIDE, CELL * SIDE);
  return texture;
}
// The crayons, one picture a step.
export function* crayons(texture) { const g = texture.image.getContext('2d'); for (const [name, n] of Object.entries(DRAWINGS)) { g.save(); g.translate(...at(n)); g.beginPath(); g.rect(0, 0, CELL, CELL); g.clip(); DRAW[name](g); g.restore(); yield; } }
// The other maps. One that does not come leaves its frame empty.
export const photos = () => Promise.allSettled(MAPS.map(async (id, n) => { const image = new Image(); image.src = `maps/${id}.webp`; await image.decode(); return { image, n }; })).then((all) => all.flatMap(({ value }) => value ?? []));
export function* paste(texture, list) { const g = texture.image.getContext('2d'); for (const { image, n } of list) { const w = image.height; g.drawImage(image, (image.width - w) / 2, 0, w, image.height, ...at(n), CELL, CELL); yield; } }

export function artSheet() {
  const texture = blankSheet(); for (const step of crayons(texture)) void step;
  // All of them at once, so the sheet goes to the graphics card a single time.
  photos().then((list) => { for (const step of paste(texture, list)) void step; texture.needsUpdate = true; });
  return texture;
}
