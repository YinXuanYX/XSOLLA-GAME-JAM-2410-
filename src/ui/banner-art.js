// The scenes behind the pilot on the banners from the shop. Each has a sky and what stands in it, `back`, and what goes past
// in front, `front`, in a box of 300 by 460 of which the lowest eighty fade into the name plate. The pilot hangs in the middle.
//
// A scene is drawn once and kept. An id in it starts with §, which bannerArt() swaps for something nobody else on the page has.
// What wears the class `live` and one that starts with `live-` moves, see ranked.css. It changes in steps, so a banner is only painted now and then.

const fill = (color, d, more = '') => `<path fill="${color}" d="${d}"${more}/>`;
const line = (color, width, d, more = '') => `<path fill="none" stroke="${color}" stroke-width="${width}" d="${d}"${more}/>`;
const disc = (color, x, y, r, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"${more}/>`;
const mirror = (art) => `<g transform="matrix(-1 0 0 1 300 0)">${art}</g>`;
const both = (art) => art + mirror(art);
const faint = (by, art, more = '') => `<g opacity="${by}"${more}>${art}</g>`;
const n = (v) => Math.round(v * 10) / 10;
const poly = (points) => `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}z`;
const spark = (x, y, r, waist = 0.22) => poly(Array.from({ length: 8 }, (_, i) => { const a = i * Math.PI / 4, l = i % 2 ? r * waist : r; return [x + Math.sin(a) * l, y - Math.cos(a) * l]; }));
const dust = (color, list, more = '') => fill(color, list.map(([x, y, r]) => `M${n(x - r)} ${n(y)}a${r} ${r} 0 1 0 ${n(r * 2)} 0a${r} ${r} 0 1 0 ${n(-r * 2)} 0z`).join(''), more);
const puffs = (color, list, floor) => `<g fill="${color}">${list.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}${floor === undefined ? '' : `<path d="M-20 ${floor}H320V480H-20z"/>`}</g>`;
const move = (list, dx, dy, k = 1) => list.map(([x, y, r]) => [x + dx, y + dy, n(r * k)]);

const stops = (list) => list.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}"${alpha < 1 ? ` stop-opacity="${alpha}"` : ''}/>`).join('');
const falling = (id, list) => `<linearGradient id="§${id}" x1="0" y1="0" x2="0" y2="1">${stops(list)}</linearGradient>`;
const round = (id, list) => `<radialGradient id="§${id}">${stops(list)}</radialGradient>`;
const paint = (id) => `url(#§${id})`;
const sky = (list) => `<defs>${falling('sky', list)}</defs><path fill="${paint('sky')}" d="M0 0H300V460H0z"/>`;

// The same numbers on every page, so a banner is the same picture everywhere.
function dice(seed) {
  let a = seed >>> 0;
  return (from = 0, to = 1) => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return from + (to - from) * (((t ^ (t >>> 14)) >>> 0) / 4294967296); };
}
const many = (count, make) => Array.from({ length: count }, (_, i) => make(i));

// ---- the mountain ----

function cinder() {
  const roll = dice(7), ash = [[-8, 12, 46], [34, -4, 40], [78, -16, 34], [2, 62, 30]], ash2 = [[-14, 70, 34], [30, 40, 30], [70, 16, 26], [104, -6, 24]];
  const flames = (k, color) => {
    const x = (v) => n(150 + v * k), y = (v) => n(268 - v * k);
    return fill(color, `M${x(-46)} ${y(0)}C${x(-60)} ${y(58)} ${x(-104)} ${y(96)} ${x(-112)} ${y(196)}C${x(-94)} ${y(142)} ${x(-70)} ${y(140)} ${x(-60)} ${y(172)}C${x(-66)} ${y(212)} ${x(-40)} ${y(226)} ${x(-34)} ${y(268)}C${x(-16)} ${y(220)} ${x(-8)} ${y(238)} ${x(4)} ${y(286)}C${x(14)} ${y(236)} ${x(24)} ${y(222)} ${x(38)} ${y(258)}C${x(42)} ${y(214)} ${x(66)} ${y(206)} ${x(58)} ${y(166)}C${x(72)} ${y(136)} ${x(98)} ${y(150)} ${x(118)} ${y(184)}C${x(106)} ${y(96)} ${x(60)} ${y(58)} ${x(46)} ${y(0)}z`);
  };
  const bomb = (x, y, r, tail) => fill('#ff8a32', `M${n(x - r * 0.8)} ${n(y + r * 0.5)}Q${tail[0]} ${tail[1]} ${tail[2]} ${tail[3]}Q${tail[0] + r} ${tail[1] - r} ${n(x + r * 0.7)} ${n(y - r * 0.6)}z`, ' opacity=".85"') + fill('#2a0b17', poly([[x - r, y], [x - r * 0.4, y - r], [x + r * 0.7, y - r * 0.8], [x + r, y + r * 0.2], [x + r * 0.2, y + r], [x - r * 0.7, y + r * 0.7]])) + fill('#ffce6b', poly([[x - r * 0.7, y + r * 0.7], [x + r * 0.2, y + r], [x + r, y + r * 0.2], [x + r * 0.1, y + r * 0.4]]));
  const embers = (color, count) => fill(color, many(count, () => { const x = roll(4, 296), y = roll(24, 372), r = roll(1, 3.4); return poly([[x, y - r], [x + r * 0.6, y], [x, y + r], [x - r * 0.6, y]]); }).join(''));
  return {
    low: ['#4b1424', '#2a0b1a', '#160611'],
    back: `${sky([[0, '#170819'], [0.26, '#43101f'], [0.5, '#a3282a'], [0.68, '#ff6a2b'], [0.82, '#ffc04d']])}<defs>${round('heat', [[0, '#fff0b0'], [0.35, '#ffb347', 0.75], [1, '#ff5a1f', 0]])}</defs>
      <circle cx="150" cy="210" r="190" fill="${paint('heat')}"/>
      ${flames(1.04, '#ff6a24')}${flames(0.84, '#ffa23a')}${flames(0.6, '#ffe08a')}
      ${both(puffs('#8d2a2c', move(ash2, 3, 6)) + puffs('#5a1a29', ash2) + puffs('#3a1022', move(ash, 0, 5)) + puffs('#24091a', ash))}
      ${bomb(36, 142, 9, [60, 170, 112, 250])}${bomb(258, 118, 11, [238, 164, 190, 252])}${bomb(76, 100, 6, [92, 150, 130, 246])}${bomb(276, 196, 7, [240, 206, 196, 258])}${bomb(18, 214, 6, [56, 220, 106, 262])}
      ${fill('#7d2130', 'M-20 480V332L18 300 40 316 66 282 92 262 104 268 118 260 134 270 150 262 168 271 184 260 198 268 210 261 236 286 262 312 284 298 320 330V480z')}
      ${fill('#ffcf6b', 'M92 262L104 268 118 260 134 270 150 262 168 271 184 260 198 268 210 261 214 270 198 277 184 269 168 280 150 271 134 279 118 269 104 277 88 270z')}
      ${fill('#50152a', 'M150 480V271L168 280 184 269 198 277 214 270 238 296 262 322 284 306 320 340V480z')}
      ${both(fill('#ff7a2e', 'M104 274C98 306 70 318 62 350 56 380 34 392 26 430H52C60 402 78 388 82 356 90 328 116 312 118 276z') + fill('#ffd873', 'M108 276C102 308 78 322 70 352 64 382 46 396 38 430H45C54 400 70 386 75 354 82 326 108 310 113 276z'))}`,
    front: `${embers('#ffd27a', 26)}${embers('#ff8f3a', 22)}
      ${fill('#ff7a2e', 'M-20 404Q40 392 90 410T190 408 320 398V480H-20z')}${fill('#ffd873', 'M-20 420Q46 408 96 424T196 422 320 412V480H-20z')}
      ${fill('#ff9a4a', 'M-12 372L16 340 30 372 46 352 66 396 86 384 112 430 90 480H-12z')}${fill('#1b0813', 'M-12 378L16 347 29 380 45 360 63 402 83 391 108 434 90 480H-12z')}
      ${fill('#ff9a4a', 'M312 356L290 326 272 366 254 344 236 392 214 382 190 432 214 480H312z')}${fill('#1b0813', 'M312 363L290 334 273 374 255 352 238 398 216 389 195 436 214 480H312z')}
      ${line('#ff6a24', 1.8, 'M6 400L18 384 24 402 40 388M52 420L62 412 74 424M262 392L272 404 290 382M232 418L246 408 254 422', ' stroke-linejoin="round"')}`,
  };
}

// ---- the sweets ----

function frosting() {
  const roll = dice(12), SPRINKLES = ['#ffffff', '#ffe14a', '#5fe3d0', '#8d7bff', '#ff3f73'];
  const edge = (r, by, waves, turn = 0) => poly(many(waves * 10, (i) => { const a = i / (waves * 10) * Math.PI * 2, l = r + Math.sin(a * waves + turn) * by + Math.sin(a * 3 + 1) * by * 0.6; return [150 + Math.cos(a) * l, 198 + Math.sin(a) * l]; }));
  const sprinkles = many(5, (k) => line(SPRINKLES[k], 4.4, many(8, () => { const a = roll(0, Math.PI * 2), l = roll(56, 88), x = 150 + Math.cos(a) * l, y = 198 + Math.sin(a) * l, t = roll(0, Math.PI), d = 4.2; return `M${n(x - Math.cos(t) * d)} ${n(y - Math.sin(t) * d)}L${n(x + Math.cos(t) * d)} ${n(y + Math.sin(t) * d)}`; }).join(''), ' stroke-linecap="round"')).join('');
  const burst = fill('#ffffff', many(14, (i) => { const a = i / 14 * Math.PI * 2, w = 0.11; return poly([[150, 198], [150 + Math.cos(a - w) * 420, 198 + Math.sin(a - w) * 420], [150 + Math.cos(a + w) * 420, 198 + Math.sin(a + w) * 420]]); }).join(''), ' opacity=".2"');
  const scoop = (x, y, r, light, dark) => disc(dark, x, y, r) + disc(light, x - r * 0.1, y - r * 0.08, r * 0.9) + fill(dark, `M${x - r - 3} ${y + r * 0.42}H${x + r + 3}V${y + r * 0.6}q-4 9-8 0q-4-4-7 1q-4 14-9 1q-4-5-8 0q-4 9-8 0q-5-6-9 1q-4 10-8-1q-3-3-6-1z`) + fill('#ffffff', `M${x - r * 0.62} ${y - r * 0.1}Q${x - r * 0.56} ${y - r * 0.6} ${x - r * 0.1} ${y - r * 0.68} ${x - r * 0.4} ${y - r * 0.42} ${x - r * 0.42} ${y - r * 0.04}z`, ' opacity=".75"');
  const cherry = (x, y) => line('#6d2a3a', 2.4, `M${x} ${y - 7}q3-14 13-18`) + disc('#b01539', x, y, 9.5) + disc('#ee2d55', x - 1.2, y - 1.2, 7.6) + fill('#ffd0da', `M${x - 5} ${y - 2}q0-4 4-5-2 2-2 5z`);
  const stripes = (x0, x1, y0, y1, a, b) => fill(a, `M${x0} ${y0}H${x1}V${y1}H${x0}z`) + fill(b, many(9, (i) => { const y = y0 + i * 26; return `M${x0} ${y + 14}L${x1} ${y}V${y + 13}L${x0} ${y + 27}z`; }).join('')) + fill('#8a2d57', `M${n(x1 - (x1 - x0) * 0.26)} ${y0}H${x1}V${y1}H${n(x1 - (x1 - x0) * 0.26)}z`, ' opacity=".22"');
  const lolly = (x, y, r, a, b) => line('#fff5ea', 4, `M${x} ${y}V470`) + disc(b, x, y, r) + line(a, r * 0.34, `M${x} ${y}c${n(r * 0.4)} ${n(-r * 0.3)} ${n(r * 0.6)} ${n(r * 0.5)} 0 ${n(r * 0.56)}c${n(-r)} ${n(-r * 0.1)} ${n(-r * 0.7)} ${n(-r * 1.3)} ${n(r * 0.24)} ${n(-r * 1.1)}c${n(r * 0.9)} ${n(r * 0.3)} ${n(r * 0.6)} ${n(r * 1.4)} ${n(-r * 0.24)} ${n(r * 1.4)}`, ' stroke-linecap="round"') + `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/>`;
  const cream = [[-8, 428, 30], [28, 414, 28], [62, 428, 26], [96, 438, 24], [132, 444, 22], [168, 444, 22], [204, 438, 24], [238, 428, 26], [272, 414, 28], [308, 428, 30]];
  const clouds = [[-6, 30, 26], [22, 22, 24], [48, 32, 19], [8, 48, 22]];
  return {
    low: ['#a34f8e', '#6a3585', '#3c2263'],
    back: `${sky([[0, '#6a5fd8'], [0.32, '#b583ea'], [0.58, '#ff9ccb'], [0.78, '#ffd3dc'], [1, '#fff1dc']])}${burst}
      ${puffs('#b48cf0', move(clouds, 4, 7)) + puffs('#ffd4ee', clouds)}${puffs('#b48cf0', move(clouds.map(([x, y, r]) => [300 - x, y, r]), -4, 47)) + puffs('#ffd4ee', clouds.map(([x, y, r]) => [300 - x, y + 40, r]))}
      ${disc('#c37a45', 150, 202, 104)}${disc('#f3b87c', 150, 198, 103)}${fill('#d63a86', edge(94, 3.4, 9))}${fill('#ff74b4', edge(90, 3.4, 9))}
      ${line('#ffb7d8', 7, 'M82 168A74 74 0 0 1 128 127', ' stroke-linecap="round"')}${line('#ffb7d8', 7, 'M76 186A75 75 0 0 1 77 184', ' stroke-linecap="round"')}${sprinkles}
      ${stripes(8, 48, 262, 470, '#fff5ea', '#ff5f9d')}${scoop(28, 246, 29, '#a9f5dc', '#5fcfb4')}${cherry(26, 212)}
      ${stripes(250, 292, 296, 470, '#fff5ea', '#7a6bf0')}${scoop(271, 280, 30, '#ffc3dc', '#ef7fb0')}${cherry(273, 245)}
      ${lolly(74, 334, 19, '#ffffff', '#ff5f9d')}${lolly(230, 352, 17, '#ffe14a', '#ff8a4a')}`,
    front: `${fill('#d86aa6', 'M-20 392Q20 372 62 388T142 398 226 390 320 376V480H-20z')}${fill('#ff9ac8', 'M-20 384Q20 364 62 380T142 390 226 382 320 368V392q-8 18-15 2-7-9-14 2-6 24-14 2-6-10-14 0-7 14-14 2-7-8-15 2-6 28-14 2-8-10-16-2-6 16-14 2-8-8-16 0-6 22-14 2-8-10-15-2-7 14-14 0-8-10-15 0-6 26-14 2-7-9-15-1-6 15-14 1-7-10-14-2-7 20-14 2-8-9-16-3z')}
      ${puffs('#ffc9e0', move(cream, 2, 7), 440)}${puffs('#fffaf2', cream, 446)}`,
  };
}

// ---- the gold ----

function gilded() {
  const GOLD = '#f0b74f', PALE = '#ffe9b0', NIGHT = '#131a40', cx = 150, cy = 322;
  const wedge = (a0, a1, r0, r1) => poly([[cx + Math.cos(a0) * r0, cy - Math.sin(a0) * r0], [cx + Math.cos(a0) * r1, cy - Math.sin(a0) * r1], [cx + Math.cos(a1) * r1, cy - Math.sin(a1) * r1], [cx + Math.cos(a1) * r0, cy - Math.sin(a1) * r0]]);
  const RAYS = 26, step = Math.PI / RAYS, rays = (odd, inset) => many(RAYS, (i) => (i % 2 === odd ? wedge(i * step + inset, (i + 1) * step - inset, 168, 520) : '')).join('');
  const tower = (x0, x1, top, flutes) => fill(NIGHT, `M${x0} 470V${top + 8}L${n((x0 + x1) / 2)} ${top}L${x1} ${top + 8}V470z`) + line(GOLD, 1.6, `M${x0} 470V${top + 8}L${n((x0 + x1) / 2)} ${top}L${x1} ${top + 8}V470`) + line(GOLD, 0.9, many(flutes, (i) => { const x = n(x0 + (x1 - x0) * (i + 1) / (flutes + 1)); return `M${x} ${top + 14}V470`; }).join(''), ' opacity=".7"');
  const side = tower(50, 66, 268, 2) + tower(32, 50, 218, 2) + tower(-6, 32, 150, 4) + fill(PALE, spark(13, 134, 13, 0.2)) + fill(GOLD, 'M32 226l9-9 9 9-9 9zM-6 160l19-9 19 9-19 9z') + line(PALE, 1.4, 'M36 246h10M36 252h10M36 258h10M2 186h22M2 193h22M2 200h22');
  const scales = (y, r, color, back, shiftBy) => many(8, (i) => { const x = i * r * 2 - 14 + shiftBy; return disc(back, x, y, r) + [1, 0.74, 0.48, 0.22].map((k) => `<circle cx="${n(x)}" cy="${y}" r="${n(r * k)}" fill="none" stroke="${color}" stroke-width="1.7"/>`).join(''); }).join('');
  const glints = many(15, (i) => { const y = 330 + i * 6.2, w = 26 + i * 9 + (i % 3) * 13; return `M${n(cx - w)} ${n(y)}Q${cx} ${n(y - 2.6)} ${n(cx + w)} ${n(y)}Q${cx} ${n(y + 2.6)} ${n(cx - w)} ${n(y)}z`; }).join('');
  const bird = (x, y, k) => fill(PALE, `M${x} ${y}q${n(10 * k)} ${n(-15 * k)} ${n(28 * k)} ${n(-14 * k)}q${n(-13 * k)} ${n(4 * k)} ${n(-17 * k)} ${n(15 * k)}l${n(14 * k)} ${n(5 * k)}l${n(-17 * k)} ${n(1 * k)}q${n(-4 * k)} ${n(10 * k)} ${n(-17 * k)} ${n(16 * k)}q${n(5 * k)} ${n(-10 * k)} ${n(5 * k)} ${n(-17 * k)}l${n(-19 * k)} ${n(-4 * k)}z`);
  return {
    low: ['#3a2b4c', '#1b1f48', '#0e1230'],
    back: `${sky([[0, '#0c1130'], [0.34, '#1b2352'], [0.56, '#5a3c56'], [0.68, '#d3853f'], [0.74, '#ffd27a']])}
      ${fill(GOLD, rays(0, 0.012), ' opacity=".8"')}${fill('#a8703a', rays(1, 0.012), ' opacity=".5"')}
      ${[182, 176].map((r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${PALE}" stroke-width="${r === 176 ? 3.4 : 1.3}"/>`).join('')}
      ${disc('#f7c564', cx, cy, 168)}${disc('#ffdc92', cx, cy, 150)}${disc('#ffedbf', cx, cy, 130)}${disc('#fff9e4', cx, cy, 106)}
      ${bird(66, 78, 0.86)}${bird(222, 54, 0.62)}${bird(252, 92, 0.46)}${fill(PALE, [[104, 34, 5], [186, 26, 4], [24, 40, 4], [276, 24, 5], [150, 12, 3], [206, 104, 3]].map(([x, y, r]) => spark(x, y, r)).join(''))}
      ${both(side)}
      ${fill('#1a2150', 'M-20 322H320V480H-20z')}${line(PALE, 2, 'M-20 322H320')}${fill('#ffdc92', glints)}`,
    front: `${scales(404, 26, GOLD, '#1b2352', 0)}${scales(430, 26, PALE, '#141a42', 26)}`,
  };
}

// ---- the city ----

function neon() {
  const roll = dice(31), LIGHTS = ['#3df0ff', '#ff4fb0', '#ffe66b'];
  const windows = (x0, x1, y0, y1, step, lit, size = [3, 4.4]) => {
    const by = { '#3df0ff': '', '#ff4fb0': '', '#ffe66b': '' }, tint = LIGHTS[Math.floor(roll(0, 3))];
    for (let y = y0; y < y1; y += step * 1.35) for (let x = x0; x <= x1 - size[0]; x += step) if (roll() < lit) by[roll() < 0.72 ? tint : LIGHTS[Math.floor(roll(0, 3))]] += `M${n(x)} ${n(y)}h${size[0]}v${size[1]}h-${size[0]}z`;
    return Object.entries(by).map(([color, d]) => (d ? fill(color, d) : '')).join('');
  };
  const block = (x0, x1, top, color, lit, { step = 7, edge = null, mast = 0 } = {}) => (mast ? line(color, 2, `M${(x0 + x1) / 2} ${top}V${top - mast}`) + `<g class="live live-blink">${disc('#ff4d5e', (x0 + x1) / 2, top - mast, 2.4)}</g>` : '') + fill(color, `M${x0} 480V${top}H${x1}V480z`) + windows(x0 + 4, x1 - 2, top + 8, 420, step, lit) + (edge ? line(edge, 1.8, `M${x0} 480V${top}H${x1}V480`) : '');
  const r = 100, cy = 206, bands = [[-100, 14], [20, 31], [38, 47], [55, 62], [71, 76], [86, 89]];
  const sun = bands.map(([a, b]) => { const w = (y) => Math.sqrt(Math.max(0, r * r - y * y)); return fill(paint('sun'), a === -100 ? `M${n(150 - w(b))} ${cy + b}A${r} ${r} 0 1 1 ${n(150 + w(b))} ${cy + b}z` : `M${n(150 - w(a))} ${cy + a}H${n(150 + w(a))}A${r} ${r} 0 0 1 ${n(150 + w(b))} ${cy + b}H${n(150 - w(b))}A${r} ${r} 0 0 1 ${n(150 - w(a))} ${cy + a}z`); }).join('');
  const board = (x, y, w, h, color, marks) => fill('#0b0626', `M${x} ${y}h${w}v${h}h-${w}z`) + line(color, 2.2, `M${x} ${y}h${w}v${h}h-${w}z`) + line(color, 2.4, marks, ' stroke-linecap="round" stroke-linejoin="round"');
  const rain = (count, from, to) => many(count, () => { const x = roll(-20, 320), y = roll(-20, 400), l = roll(from, to); return `M${n(x)} ${n(y)}l${n(-l * 0.2)} ${n(l)}`; }).join('');
  return {
    low: ['#4b1470', '#210a4c', '#0c0628'],
    back: `<defs>${falling('sun', [[0, '#fff08a'], [0.45, '#ff9a5c'], [1, '#ff2f8f']])}${round('haze', [[0, '#ff5fb0', 0.7], [1, '#ff3d8f', 0]])}</defs>${sky([[0, '#06051c'], [0.3, '#1b0c4c'], [0.54, '#66198a'], [0.72, '#ff3f8e'], [0.86, '#ff9a5c']])}
      ${dust('#ffffff', many(26, () => [roll(0, 300), roll(0, 120), n(roll(0.5, 1.3))]), ' opacity=".8"')}<circle cx="150" cy="${cy}" r="170" fill="${paint('haze')}"/>${sun}
      ${block(-6, 30, 176, '#5b1c86', 0.26)}${block(40, 66, 214, '#5b1c86', 0.24)}${block(74, 98, 252, '#5b1c86', 0.2)}${block(204, 228, 246, '#5b1c86', 0.2)}${block(234, 262, 196, '#5b1c86', 0.24)}${block(270, 306, 160, '#5b1c86', 0.26)}
      ${line('#3df0ff', 2, 'M-10 246C70 262 200 214 310 232', ' opacity=".85"')}${line('#ffffff', 0.8, 'M-10 246C70 262 200 214 310 232')}${line('#ffb14a', 2, 'M-10 262C80 284 210 238 310 254', ' opacity=".85"')}
      ${dust('#ffffff', [[24, 249, 2.4], [70, 250, 2], [232, 228, 2.4], [276, 229, 2]])}${dust('#ffd98a', [[44, 270, 2.4], [252, 250, 2.4]])}
      ${block(-8, 22, 118, '#230d52', 0.42, { mast: 26 })}${block(22, 54, 232, '#1c0a45', 0.42)}${block(54, 80, 296, '#230d52', 0.36)}${block(222, 250, 286, '#230d52', 0.36)}${block(246, 280, 218, '#1c0a45', 0.42, { mast: 20 })}${block(280, 308, 136, '#230d52', 0.42)}
      <g class="live live-hum">${board(6, 150, 20, 74, '#ff4fb0', 'M11 160h10M16 160v9M11 176l5-6 5 6M11 184h10v8h-10zM12 200l4 5 5-8M11 212h10')}</g>${board(258, 240, 18, 50, '#3df0ff', 'M263 250h8M263 256h8M267 256v8M263 272l4-5 4 5M263 280h8')}
      <g class="live live-hum">${disc('none', 38, 218, 11, ' stroke="#ffe66b" stroke-width="3"')}${fill('#ffe66b', 'M34 212l10 6-10 6z')}</g>`,
    front: `${line('#bfe9ff', 1.1, rain(46, 14, 34), ' opacity=".42"')}
      ${fill('#0c0628', 'M-10 480V356H34V372H70V398H100V480zM310 480V342H272V366H236V392H204V480z')}${line('#3df0ff', 2.4, 'M-10 356H34V372H70V398H100V480')}${line('#ff4fb0', 2.4, 'M310 342H272V366H236V392H204V480')}
      ${windows(0, 30, 366, 440, 8, 0.4)}${windows(276, 300, 352, 440, 8, 0.4)}${line('#ffffff', 1.4, rain(12, 26, 46), ' opacity=".5"')}`,
  };
}

// ---- the moon ----

function aurora() {
  const roll = dice(44);
  // A curtain of the northern lights: strips of uneven height that stand on one long fold.
  const curtain = (at, height, id, strength) => many(62, (i) => { const x = -10 + i * 5.2, y = at(x), h = height * roll(0.45, 1.1) * (0.8 + 0.2 * Math.sin(i * 0.7)); return `<path fill="${paint(id)}" opacity="${n(roll(0.35, 1) * strength * 10) / 10}" d="M${n(x)} ${n(y)}L${n(x + 5.6)} ${n(at(x + 5.6))}V${n(y - h)}H${n(x)}z"/>`; }).join('');
  const peak = (points, snow) => fill('#0d2a58', poly(points)) + snow;
  const glints = (color, count, from, to, spread) => fill(color, many(count, () => { const t = roll(), y = from + (to - from) * t, w = roll(6, 20 + 26 * t), x = 150 + roll(-1, 1) * (34 + spread * t); return `M${n(x - w)} ${n(y)}Q${n(x)} ${n(y - 1.4 - t)} ${n(x + w)} ${n(y)}Q${n(x)} ${n(y + 1.4 + t)} ${n(x - w)} ${n(y)}z`; }).join(''));
  const pine = (x, top, k, color) => fill(color, `M${x} ${top}l${n(9 * k)} ${n(22 * k)}h${n(-4 * k)}l${n(10 * k)} ${n(22 * k)}h${n(-5 * k)}l${n(12 * k)} ${n(26 * k)}h${n(-6 * k)}l${n(13 * k)} ${n(30 * k)}h${n(-26 * k)}v${n(60 * k)}h${n(-6 * k)}v${n(-60 * k)}h${n(-26 * k)}l${n(13 * k)} ${n(-30 * k)}h${n(-6 * k)}l${n(12 * k)} ${n(-26 * k)}h${n(-5 * k)}l${n(10 * k)} ${n(-22 * k)}h${n(-4 * k)}z`);
  const floe = (x, y, w, h) => fill('#4f8db8', `M${x} ${y}L${n(x + w * 0.2)} ${n(y + h * 1.7)}H${n(x + w * 0.84)}L${x + w} ${n(y + h * 0.3)}z`) + fill('#e6f8ff', `M${x} ${y}L${n(x + w * 0.24)} ${n(y - h)}L${n(x + w * 0.8)} ${n(y - h * 0.8)}L${x + w} ${n(y + h * 0.3)}L${n(x + w * 0.6)} ${n(y + h * 0.7)}z`);
  return {
    low: ['#0f3a63', '#0a1f4a', '#060f2c'],
    back: `<defs>${falling('green', [[0, '#7a4dff', 0], [0.4, '#7a5bff', 0.5], [0.8, '#2fffa8', 0.9], [1, '#d8fff0', 1]])}${falling('violet', [[0, '#ff5fd0', 0], [0.5, '#a05bff', 0.5], [1, '#5fe9ff', 0.9]])}${round('moon', [[0, '#dff6ff', 0.75], [0.5, '#8fe8e0', 0.28], [1, '#4fd0c8', 0]])}</defs>
      ${sky([[0, '#040925'], [0.36, '#0a2154'], [0.6, '#11507a'], [0.72, '#2fa39a'], [0.76, '#9fe8d0']])}
      ${dust('#ffffff', many(54, () => [roll(0, 300), roll(0, 250), n(roll(0.4, 1.4))]), ' opacity=".9"')}<g class="live live-twinkle">${fill('#ffffff', [[40, 40, 6], [258, 88, 5], [214, 28, 4], [98, 82, 4]].map(([x, y, r]) => spark(x, y, r, 0.16)).join(''))}</g>
      <circle cx="150" cy="186" r="176" fill="${paint('moon')}"/>${disc('#c4dcf0', 150, 186, 90)}${fill('#f2faff', 'M150 96A90 90 0 1 0 214 250 96 96 0 0 1 150 96z')}${dust('#d3e6f4', [[96, 158, 11], [84, 206, 8], [108, 238, 13], [118, 124, 7], [74, 182, 4]])}${dust('#a9c8e2', [[206, 150, 10], [222, 196, 7], [196, 236, 9]])}
      <g class="live live-sway">${curtain((x) => 142 + Math.sin(x / 46) * 26 + x * 0.10, 150, 'violet', 0.7)}</g>${curtain((x) => 226 - x * 0.16 + Math.sin(x / 34 + 1.4) * 20, 170, 'green', 0.95)}
      ${peak([[-20, 480], [-20, 268], [12, 232], [30, 258], [48, 244], [84, 312], [110, 332], [110, 480]], fill('#bfe6f4', 'M12 232L30 258 24 268 14 258 6 272 -4 262 -20 282V268zM48 244L64 274 54 270 46 282 38 264z') + fill('#5f9cc4', 'M12 232L30 258 24 268 14 258zM48 244L64 274 54 270z'))}
      ${peak([[320, 480], [320, 240], [290, 210], [268, 246], [250, 232], [222, 300], [190, 332], [190, 480]], fill('#bfe6f4', 'M290 210L320 240V262L306 246 296 262 284 244 274 252 268 246zM250 232L262 250 252 262 244 254 236 268z') + fill('#5f9cc4', 'M290 210L320 240V262L306 246 296 262zM250 232L262 250 252 262z'))}
      ${fill('#0b2a5c', 'M-20 332H320V480H-20z')}${fill('#2fa39a', 'M-20 332H320V338H-20z', ' opacity=".6"')}${glints('#7ff0d0', 30, 338, 430, 120)}${glints('#f2faff', 36, 336, 440, 92)}`,
    front: `${floe(-14, 398, 62, 8)}${floe(228, 388, 54, 7)}${floe(52, 424, 46, 7)}${floe(186, 420, 58, 8)}
      ${pine(16, 300, 1.05, '#0a2148')}${pine(286, 280, 1.2, '#0a2148')}${pine(-4, 330, 1.2, '#050f2c')}${pine(44, 366, 0.8, '#050f2c')}${pine(258, 350, 0.95, '#050f2c')}${pine(306, 330, 1.1, '#050f2c')}`,
  };
}

// ---- the deep ----

function abyss() {
  const roll = dice(53), GOLD = '#ffcf5f', SHADE = '#c07a26', LIGHT = '#fff0b4';
  // The crown stands behind the helmet like the rays behind a saint, a trident on every other point.
  const at = (a, l) => [150 + Math.sin(a) * l, 172 - Math.cos(a) * l];
  const points = many(13, (i) => { const a = (i - 6) * 0.262, tall = i % 2 === 0, l = tall ? 128 - Math.abs(i - 6) * 3 : 104, w = 0.075;
    const blade = fill(GOLD, poly([at(a - w, 70), at(a - w * 0.5, l * 0.86), at(a, l), at(a, 70)])) + fill(SHADE, poly([at(a, 70), at(a, l), at(a + w * 0.5, l * 0.86), at(a + w, 70)]));
    const fork = tall ? line(GOLD, 3.6, [-1, 1].map((s) => { const [x0, y0] = at(a, l * 0.80), [x1, y1] = at(a + s * 0.085, l * 0.84), [x2, y2] = at(a + s * 0.074, l * 0.95); return `M${n(x0)} ${n(y0)}Q${n(x1)} ${n(y1)} ${n(x2)} ${n(y2)}`; }).join(''), ' stroke-linecap="round"') : disc('#eafffb', ...at(a, l + 4).map(n), 4);
    return blade + fork; }).join('');
  const gems = many(9, (i) => { const [x, y] = at((i - 4) * 0.36, 74); return disc('#0a4b66', n(x), n(y), 6) + disc(i % 2 ? '#5ffbe6' : '#ff6f8f', n(x), n(y), 4.2) + disc('#ffffff', n(x - 1.3), n(y - 1.4), 1.3); }).join('');
  const rays = [[24, -40, 40], [82, 30, 34], [132, 110, 30], [176, 190, 30], [226, 262, 36], [280, 340, 44]].map(([x, to, w]) => fill(paint('ray'), `M${x - 8} -10H${x + 8}L${to + w} 400H${to - w}z`)).join('');
  const column = (x, top, w, color, light) => fill(color, `M${x - w * 0.8} ${top}h${w * 1.6}v6h${-w * 0.2}v5h${-w * 1.2}v-5h${-w * 0.2}zM${x - w * 0.5} ${top + 11}h${w}V480h${-w}z`) + line(light, 1.4, `M${n(x - w * 0.24)} ${top + 16}V470M${n(x + w * 0.02)} ${top + 16}V470`, ' opacity=".6"');
  const jelly = (x, y, k, color, dark) => `<g class="live live-sway">${line(color, 1.8, many(5, (i) => { const u = x + (i - 2) * 5 * k; return `M${n(u)} ${y}q${n(5 * k)} ${n(12 * k)} 0 ${n(24 * k)}t${n((i % 2 ? 3 : -3) * k)} ${n((20 + i * 3) * k)}`; }).join(''), ' opacity=".7" stroke-linecap="round"')}${fill(dark, `M${n(x - 17 * k)} ${y}C${n(x - 17 * k)} ${n(y - 26 * k)} ${n(x + 17 * k)} ${n(y - 26 * k)} ${n(x + 17 * k)} ${y}q${n(-4 * k)} ${n(5 * k)} ${n(-8.5 * k)} 0q${n(-4 * k)} ${n(5 * k)} ${n(-8.5 * k)} 0q${n(-4 * k)} ${n(5 * k)} ${n(-8.5 * k)} 0q${n(-4 * k)} ${n(5 * k)} ${n(-8.5 * k)} 0z`)}${fill(color, `M${n(x - 13 * k)} ${n(y - 3 * k)}C${n(x - 13 * k)} ${n(y - 20 * k)} ${n(x + 6 * k)} ${n(y - 21 * k)} ${n(x + 8 * k)} ${n(y - 13 * k)}C${n(x)} ${n(y - 15 * k)} ${n(x - 5 * k)} ${n(y - 10 * k)} ${n(x - 6 * k)} ${n(y - 3 * k)}z`)}</g>`;
  const fish = (x, y, k) => `M${n(x)} ${n(y)}q${n(6 * k)} ${n(-5 * k)} ${n(13 * k)} 0l${n(5 * k)} ${n(-3.4 * k)}v${n(6.8 * k)}l${n(-5 * k)} ${n(-3.4 * k)}q${n(-7 * k)} ${n(5 * k)} ${n(-13 * k)} 0z`;
  const bubbles = many(16, () => { const x = n(roll(6, 294)), y = n(roll(60, 390)), r = n(roll(1.6, 5.6)); return `<circle cx="${x}" cy="${y}" r="${r}" fill="#d8fffa" fill-opacity=".16" stroke="#d8fffa" stroke-width="1.1"/>` + disc('#ffffff', n(x - r * 0.35), n(y - r * 0.4), n(r * 0.24)); }).join('');
  const kelp = (x, top, color, w = 9) => fill(color, `M${x} 480C${x - w * 2} ${top + 120} ${x + w * 2} ${top + 80} ${x} ${top}C${x + w * 3.4} ${top + 76} ${x - w * 0.4} ${top + 124} ${x + w * 1.6} 480z`);
  const coral = (x, y, color) => line(color, 7, `M${x} ${y + 60}V${y + 8}M${x} ${y + 34}q-16-4-17-24M${x} ${y + 24}q15-4 15-20M${x - 13} ${y + 24}q-10-2-11-14`, ' stroke-linecap="round"');
  return {
    low: ['#0b4a72', '#082a57', '#051534'],
    back: `<defs>${falling('ray', [[0, '#eafffb', 0.62], [0.5, '#bff8f0', 0.16], [1, '#bff8f0', 0]])}${round('halo', [[0, '#ffe9a0', 0.75], [0.5, '#ffd36e', 0.22], [1, '#ffd36e', 0]])}</defs>${sky([[0, '#8ff5e2'], [0.1, '#4bd6d0'], [0.34, '#15869f'], [0.62, '#0b4a7c'], [0.9, '#071d49']])}
      ${rays}${line('#eafffb', 2.4, 'M-10 14Q20 6 46 15T104 13 160 16 218 11 270 16 320 12M-10 26Q34 20 66 28T150 25 236 28 320 23', ' opacity=".6"')}
      ${fill('#137b98', 'M-10 480V300L20 276 50 300V480zM16 276V250h8v26zM214 480V318C214 270 280 270 280 318V480zM243 284v-24h8v24z')}
      ${fill('#0f6a8c', 'M22 92C42 70 74 62 96 70 82 74 78 80 76 88 96 92 104 104 102 120 90 104 74 102 62 104 52 112 38 116 14 114 34 108 40 104 42 100 34 98 28 96 22 92z', ' transform="rotate(-8 60 92)"')}
      ${fill('#d8fffa', [[232, 96, 1], [250, 104, 0.9], [218, 108, 0.8], [240, 116, 1], [262, 120, 0.8], [226, 124, 0.7], [246, 130, 0.7], [208, 98, 0.6], [272, 108, 0.7]].map((f) => fish(...f)).join(''), ' opacity=".85"')}
      ${column(14, 262, 17, '#0c4f7b', '#2fb0c0')}${column(44, 292, 15, '#0c4f7b', '#2fb0c0')}${column(72, 330, 13, '#0a3f69', '#2590a8')}${fill('#0c4f7b', 'M-10 262L26 238 62 262z')}${column(288, 246, 18, '#0c4f7b', '#2fb0c0')}${column(256, 300, 15, '#0a3f69', '#2590a8')}${column(228, 344, 12, '#0a3f69', '#2590a8')}
      <circle cx="150" cy="172" r="160" fill="${paint('halo')}"/>${points}
      <circle cx="150" cy="172" r="74" fill="none" stroke="${SHADE}" stroke-width="15"/><circle cx="150" cy="172" r="76" fill="none" stroke="${GOLD}" stroke-width="10"/><circle cx="150" cy="172" r="80" fill="none" stroke="${LIGHT}" stroke-width="2"/>${gems}`,
    front: `${jelly(38, 220, 1.1, '#ffb3e6', '#e05fb4')}${jelly(268, 196, 0.8, '#c9b3ff', '#8a5fe0')}${bubbles}
      ${coral(28, 392, '#ff6f8f')}${coral(268, 396, '#ffa14a')}${kelp(4, 296, '#0d6470')}${kelp(290, 312, '#0d6470')}${kelp(22, 350, '#06304e', 11)}${kelp(-10, 330, '#041f3b', 12)}${kelp(272, 356, '#06304e', 11)}${kelp(302, 336, '#041f3b', 12)}${fill('#041c38', 'M-20 480V424Q40 404 96 430T206 432 320 416V480z')}`,
  };
}

// ---- the ship ----

function dreadnought() {
  const roll = dice(68), HULL = '#474d80', LIT = '#8f97cf', DARK = '#22244f', DEEP = '#12122f';
  const lights = (list, color) => dust(color, list.map(([x, y]) => [x, y, 1.25]));
  const row = (x0, y0, x1, y1, count) => many(count, (i) => [x0 + (x1 - x0) * i / (count - 1), y0 + (y1 - y0) * i / (count - 1)]).filter(() => roll() < 0.78);
  // The right half of the bow from below. The mouth of its gun is behind the helmet of the pilot.
  const half = fill(DARK, 'M196 92L258 34 330 4V44L268 82 214 118z') + fill(LIT, 'M196 92L258 34 330 4V11L260 41 200 98z')
    + fill(HULL, 'M150 22L182 34 208 72 276 92 330 100V134L262 138 210 132 150 146z') + fill(LIT, 'M150 22L182 34 208 72 276 92 330 100V106L274 98 204 79 178 41 150 31z') + fill(DARK, 'M150 146L210 132 262 138 330 134V152L268 166 222 184 200 232 172 250 150 256z')
    + fill(DEEP, 'M200 232L222 184 268 166 330 152V170L276 184 238 204 214 246 186 268 172 250z') + fill(HULL, 'M150 -20H160L166 2 174 6 178 30 150 22z') + fill(LIT, 'M150 -20H160L163 -8H150zM166 2L174 6 176 14 168 12z')
    + fill(DEEP, 'M214 100L246 108 246 118 214 112zM258 111L292 116 292 124 258 121zM172 52L186 58 190 72 176 68z') + fill(DARK, 'M232 78L252 62 262 66 246 84z')
    + line('#7ef0ff', 1.8, 'M210 132L262 138 330 134') + line('#ff5b9d', 2.4, 'M222 184L268 166 330 152') + lights([...row(214, 88, 322, 112, 17), ...row(218, 126, 322, 128, 15)], '#ffe9a0') + lights([...row(208, 176, 262, 154, 9), ...row(270, 158, 322, 146, 7), ...row(184, 238, 200, 200, 5)], '#7ef0ff');
  const ring = (r, w, color, dash = '') => `<circle cx="150" cy="172" r="${r}" fill="none" stroke="${color}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
  const fighter = (x, y, k, turn) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${k})">${fill('#7ef0ff', 'M-2.4 9L0 46 2.4 9z', ' opacity=".7"')}${fill('#ffffff', 'M-1.2 9L0 26 1.2 9z')}${fill('#e8ecff', 'M0-14L4 0 15 10 4 8 0 11z')}${fill('#8d95d0', 'M0-14L-4 0-15 10-4 8 0 11z')}${fill('#ff5b9d', 'M0-6L1.8 1 0 4-1.8 1z')}</g>`;
  const rock = (x, y, r, seed) => { const own = dice(seed), edge = many(9, (i) => { const a = i / 9 * Math.PI * 2, l = r * own(0.72, 1.08); return [x + Math.cos(a) * l, y + Math.sin(a) * l * 0.82]; }); return fill('#24103f', poly(edge)) + fill('#5b2a6a', poly([edge[4], edge[5], edge[6], edge[7], [x + r * 0.1, y - r * 0.12], [x - r * 0.34, y + r * 0.16]])) + fill('#ff9a7a', poly([edge[5], edge[6], [x - r * 0.12, y - r * 0.38], [x - r * 0.5, y - r * 0.12]])); };
  const beam = (d, color) => line(color, 5, d, ' opacity=".35"') + line(color, 2.2, d) + line('#ffffff', 0.9, d);
  return {
    pose: { size: 0.88, y: 30 }, low: ['#431a5e', '#220f45', '#0c0722'],
    back: `<defs>${round('mist', [[0, '#ff5fb0', 0.72], [0.55, '#a02fa0', 0.3], [1, '#5a1a90', 0]])}${round('deep', [[0, '#3f7dff', 0.6], [0.6, '#2a3fb0', 0.22], [1, '#1a1a70', 0]])}${round('gun', [[0, '#ffffff'], [0.3, '#ffd6f4'], [0.55, '#ff5bc0', 0.85], [1, '#a02fff', 0]])}</defs>${sky([[0, '#02020a'], [0.32, '#10082e'], [0.56, '#3a1268'], [0.76, '#a82c7c'], [0.9, '#ff8a66']])}
      <circle cx="44" cy="262" r="150" fill="${paint('mist')}"/><circle cx="270" cy="250" r="150" fill="${paint('deep')}"/><circle cx="246" cy="330" r="110" fill="${paint('mist')}"/><circle cx="70" cy="40" r="130" fill="${paint('deep')}"/>
      ${dust('#ffffff', many(70, () => [roll(0, 300), roll(0, 380), n(roll(0.4, 1.4))]), ' opacity=".9"')}<g class="live live-twinkle">${fill('#ffffff', [[24, 200, 7], [282, 236, 6], [34, 330, 5], [254, 306, 6]].map(([x, y, r]) => spark(x, y, r, 0.14)).join(''))}</g>
      ${disc('#e06a7a', 40, 292, 26)}${fill('#7a2a6a', 'M58 274A26 26 0 0 1 21 311 30 30 0 0 0 58 274z')}${line('#ffd0a0', 4.6, 'M20 276C-14 300 -4 318 34 306 74 292 92 270 60 276', ' stroke-linecap="round"')}
      ${both(half)}${fill(LIT, 'M150 22L155 34 153 146H147L145 34z')}
      ${ring(76, 16, DEEP)}${ring(80, 7, HULL)}${ring(84, 2, LIT)}${ring(76, 5, '#7ef0ff', '10 5.9')}<circle class="live live-pulse" cx="150" cy="172" r="104" fill="${paint('gun')}"/>${disc('#fff0fb', 150, 172, 58)}
      ${beam('M232 206L330 300', '#ff5b9d')}${beam('M68 206L-30 270', '#7ef0ff')}`,
    front: `${fighter(38, 246, 0.86, 18)}${fighter(16, 286, 0.62, 18)}${fighter(66, 296, 0.62, 18)}${fighter(266, 262, 0.86, -20)}${fighter(288, 304, 0.6, -20)}${fighter(238, 310, 0.6, -20)}
      ${disc('#ffb08a', 150, 700, 306)}${disc('#7a2470', 150, 703, 304)}${disc('#3a1258', 150, 716, 306)}${rock(22, 372, 24, 5)}${rock(282, 382, 28, 8)}${rock(64, 408, 13, 9)}${rock(236, 416, 14, 12)}${rock(52, 352, 6, 14)}${rock(252, 356, 7, 15)}`,
  };
}

// ---- the storm ----

function sovereign() {
  const roll = dice(83), GOLD = '#ffc65a', PALE = '#fff0b8', SHADE = '#c9772c', RED = '#e0274a';
  const feather = (a, l, w, lift) => { const x = (k, s) => 176 + Math.cos(a) * l * k - Math.sin(a) * s * w, y = (k, s) => 214 - Math.sin(a) * l * k - Math.cos(a) * s * w - Math.sin(k * Math.PI * 0.5) * lift;
    const tip = `${n(x(1, 0))} ${n(y(1, 0))}`, up = `${n(x(0.1, 1))} ${n(y(0.1, 1))}`, mid = `${n(x(0.62, 1.05))} ${n(y(0.62, 1.05))}`, low = `${n(x(0.62, -0.9))} ${n(y(0.62, -0.9))}`, base = `${n(x(0, 0))} ${n(y(0, 0))}`;
    return fill(paint('wing'), `M${base}L${up}Q${mid} ${tip}Q${low} ${base}z`) + fill('#a8443a', `M${base}Q${n(x(0.6, 0))} ${n(y(0.6, 0))} ${tip}Q${low} ${base}z`, ' opacity=".62"') + line(PALE, 1.4, `M${up}Q${mid} ${tip}`); };
  const wing = [[-0.34, 104, 11, 0], [-0.10, 124, 12, 4], [0.14, 142, 13, 8], [0.38, 158, 13, 10], [0.62, 172, 13, 10], [0.86, 180, 12, 6]].map((f) => feather(...f)).join('');
  const bolt = (points, width) => { const d = `M${points.map((p) => p.join(' ')).join('L')}`; return line('#8f6bff', width * 3.4, d, ' opacity=".38" stroke-linejoin="round"') + line('#cdbaff', width * 1.7, d, ' stroke-linejoin="round"') + line('#ffffff', width * 0.8, d, ' stroke-linejoin="round"'); };
  const crown = fill(SHADE, 'M96 86L88 34 114 58 126 18 141 52 150 4 159 52 174 18 186 58 212 34 204 86z') + fill(GOLD, 'M96 86L88 34 114 58 126 18 141 52 150 4V86z') + fill(PALE, 'M88 34L114 58 112 72zM126 18L141 52 134 66zM150 4L150 50 144 62z') + fill('#8d4a1c', 'M212 34L186 58 190 74zM174 18L159 52 167 66z')
    + fill('#8d4a1c', 'M94 84Q150 98 206 84L204 101Q150 115 96 101z') + fill(GOLD, 'M95 83Q150 97 205 83L204 96Q150 110 96 96z') + fill(PALE, 'M95 83Q150 97 205 83L204.6 86Q150 100 95.4 86z')
    + [[150, 98, 6.4], [122, 95.6, 4.6], [178, 95.6, 4.6], [104, 92, 3.4], [196, 92, 3.4]].map(([x, y, r]) => fill('#7a1030', poly([[x, y - r - 1.4], [x + r + 1.2, y], [x, y + r + 1.4], [x - r - 1.2, y]])) + fill(RED, poly([[x, y - r], [x + r, y], [x, y + r], [x - r, y]])) + fill('#ff9ab0', poly([[x, y - r], [x + r * 0.2, y - r * 0.1], [x - r, y]]))).join('')
    + [[88, 34, 4.4], [126, 18, 4.8], [150, 4, 5.6], [174, 18, 4.8], [212, 34, 4.4]].map(([x, y, r]) => disc('#8d4a1c', x, y, r + 1.2) + disc('#eaf3ff', x, y, r) + disc('#ffffff', n(x - r * 0.3), n(y - r * 0.3), n(r * 0.4))).join('');
  const top = [[-12, 10, 44], [30, -8, 40], [70, -22, 34], [-14, 62, 30]], under = [[-10, 78, 34], [24, 48, 32], [62, 26, 28], [96, 6, 22]];
  const far = [[-6, 338, 32], [36, 326, 28], [74, 344, 24], [112, 356, 20], [188, 356, 20], [226, 344, 24], [264, 326, 28], [306, 338, 32]], near = [[-8, 408, 40], [40, 402, 34], [86, 420, 30], [132, 432, 26], [176, 432, 26], [218, 418, 32], [262, 402, 36], [310, 408, 40]];
  const swirl = many(5, (i) => line(i % 2 ? '#3a2878' : '#6a4aa6', 13 - i, `M${n(150 - 150 + i * 14)} ${n(214 - i * 4)}A${150 - i * 14} ${n(120 - i * 10)} 0 0 1 ${n(150 + 150 - i * 14)} ${n(214 - i * 4)}`, ` opacity=".5" stroke-dasharray="${70 + i * 22} ${16 + i * 6} ${34 + i * 9} ${12}" stroke-linecap="round"`)).join('');
  return {
    pose: { size: 0.9, y: 30 }, low: ['#4e2f86', '#291a5c', '#130c33'],
    back: `<defs>${round('eye', [[0, '#fff6d0'], [0.3, '#ffd57a', 0.85], [0.65, '#ff8a5a', 0.3], [1, '#c0507a', 0]])}${falling('wing', [[0, '#fff3c4'], [0.4, '#ffc65a'], [1, '#e0583a']])}</defs>${sky([[0, '#0a0822'], [0.28, '#211850'], [0.5, '#523489'], [0.66, '#b8607e'], [0.78, '#ffc56b']])}
      ${swirl}<circle cx="150" cy="196" r="180" fill="${paint('eye')}"/>${fill('#fff3c8', many(24, (i) => { const a = i / 24 * Math.PI * 2, w = i % 2 ? 0.02 : 0.035; const p = (b, l) => [150 + Math.cos(b) * l, 196 + Math.sin(b) * l]; return poly([p(a - w, 92), p(a, i % 2 ? 190 : 250), p(a + w, 92)]); }).join(''), ' opacity=".42"')}
      <g class="live live-flash">${bolt([[34, 60], [52, 118], [30, 134], [50, 196], [24, 214], [44, 292], [30, 330]], 3)}${bolt([[50, 196], [76, 224], [70, 250]], 1.8)}</g><g class="live live-flash late">${bolt([[268, 54], [246, 116], [272, 138], [250, 204], [280, 226], [258, 306], [270, 340]], 3)}${bolt([[250, 204], [226, 236], [232, 262]], 1.8)}</g>
      ${both(wing)}
      ${both(puffs('#8a5a9e', move(under, 2, 6)) + puffs('#4a3486', under) + puffs('#33246a', move(top, 0, 5)) + puffs('#160f38', top))}
      ${puffs('#ffd08a', move(far, 0, -5), 372)}${puffs('#c26a86', far, 376)}<g transform="translate(9 20) scale(.94)">${crown}<g class="live live-flash">${line('#e6dcff', 1.8, 'M93 34L101 26 106 30 113 20 121 20M131 16L137 6 141 12 145 6M155 6L160 14 165 8 169 16M179 20L188 20 193 30 199 26 207 34', ' stroke-linejoin="round"')}</g></g>`,
    front: `${fill(PALE, many(20, () => spark(roll(8, 292), roll(90, 380), roll(1.6, 4.4), 0.2)).join(''))}
      ${puffs('#ffb27a', move(near, 0, -5), 436)}${puffs('#6a4196', near, 440)}${puffs('#33206a', move(near, 14, 20), 452)}`,
  };
}

const DRAWN = { 'cinder-maw': cinder, 'frosting-kingdom': frosting, 'gilded-horizon': gilded, 'neon-meridian': neon, 'aurora-moonwake': aurora, 'abyssal-crown': abyss, 'nebula-dreadnought': dreadnought, 'stormcrown-sovereign': sovereign };
export const SCENES = Object.keys(DRAWN);
const kept = {};
/** The scene of a banner: `back` and `front` as markup, `low` with the three tones under the name, `pose` of the pilot. */
export const scene = (id) => (kept[id] ??= DRAWN[id]?.() ?? null);
