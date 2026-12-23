import { surface } from '../../../render/surfaces.js';
import { liteMaterial } from './lite.js';
import { M, SECOND } from './kit.js';

const vec3 = (v) => `vec3(${v.map((x) => x.toFixed(3)).join(', ')})`;

// Shared by the full material and the one for Low.
export const PATTERNS = /* glsl */ `
vec3 second(float i) { ${SECOND.slice(0, -1).map((c, i) => `if (i < ${i}.5) return ${vec3(c)};`).join(' ')} return ${vec3(SECOND.at(-1))}; }
// Share of a pixel \`w\` wide that a band from 0 to \`k\` covers, repeating every unit.
float band(float x, float w, float k) { w = max(w, 1e-4); float a = x - 0.5 * w, b = x + 0.5 * w; return clamp((floor(b) * k + min(fract(b), k) - floor(a) * k - min(fract(a), k)) / w, 0.0, 1.0); }
float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;

const PARS = /* glsl */ `
varying vec3 vRest, vRestN; ${PATTERNS}
// Hundreds and thousands: a stick of sugar in most cells, each turned its own way. Returns how much of one is here.
float sticks(vec2 p, out float id) {
  float best = 0.0; id = 0.0; vec2 cell = floor(p);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = cell + vec2(i, j); float r = dice(c); if (r > 0.80) continue;
    vec2 o = p - c - 0.5 - (vec2(dice(c + 7.1), dice(c + 13.7)) - 0.5) * 0.7; float a = r * 41.0, s = sin(a), k = cos(a); o = vec2(o.x * k + o.y * s, o.y * k - o.x * s);
    float d = length(vec2(max(0.0, abs(o.x) - 0.24), o.y)); float here = smoothstep(0.115, 0.075, d); if (here > best) { best = here; id = fract(r * 91.7); }
  }
  return best;
}
vec3 mixed(float id) { return id < 0.17 ? vec3(0.95, 0.20, 0.42) : id < 0.34 ? vec3(0.98, 0.76, 0.12) : id < 0.51 ? vec3(0.16, 0.78, 0.60) : id < 0.68 ? vec3(0.50, 0.30, 0.90) : id < 0.85 ? vec3(0.98, 0.42, 0.06) : vec3(0.97, 0.95, 0.92); }`;

// `vS` is the uv, whose meaning depends on the kind (see kit.js). Grain is looked up where a piece was built and not
// where it stands, so it sticks to things that move.
const BODY = /* glsl */ `
  float code = floor(vColor.a * 255.0 + 0.5), kindAt = floor(code / 16.0), extra = code - kindAt * 16.0; int kind = int(kindAt + 0.5);
  vec3 tint = vColor.rgb * vColor.rgb, rn = normalize(vRestN), v = normalize(cameraPosition - vW); float dist = distance(cameraPosition, vW), look = clamp(dot(v, n), 0.0, 1.0), rim = pow(1.0 - look, 3.0), close = 1.0 - smoothstep(60.0, 210.0, dist), t = uClock.x;
  float toSun = dot(n, uSunDir), behind = pow(clamp(dot(-v, uSunDir), 0.0, 1.0), 3.0);
  vec4 broad = tri(vRest, rn, 0.035), fine = tri(vRest, rn, 0.33);
  vec2 w = fwidth(vS);
  col = tint; rough = 0.5; metal = 0.0;
  if (kind == ${M.CAKE}) {
    vec4 crumb = tri(vRest, rn, 0.95); float hole = smoothstep(0.24, 0.05, fine.g) * close, small = smoothstep(0.20, 0.04, crumb.g) * close;
    col *= mix(0.80, 1.12, broad.r * 0.5 + fine.r * 0.5) * (1.0 - 0.42 * hole) * (1.0 - 0.25 * small); rough = 0.95; bump = -hole * 0.16 - small * 0.04 + fine.r * 0.10;
    glow = tint * uSunCol * 0.018 * smoothstep(-0.6, 0.6, toSun);
  } else if (kind == ${M.CREAM}) {
    col *= mix(0.94, 1.05, broad.r); rough = 0.46 + 0.10 * fine.r; bump = broad.r * 0.35 + fine.r * 0.03 * close;
    glow = tint * uSunCol * (0.030 * smoothstep(-0.9, 0.5, toSun) + 0.045 * behind * (1.0 - look)) + tint * 0.05 * rim;
  } else if (kind == ${M.GLAZE}) {
    col *= mix(0.96, 1.04, broad.b); rough = 0.10 + 0.05 * fine.r; bump = broad.r * 0.05; glow = tint * uSunCol * 0.012 * smoothstep(-0.7, 0.4, toSun);
  } else if (kind == ${M.STRIPE}) {
    float x = vS.x + vS.y, px = w.x + (w.y > 0.5 ? 0.0 : w.y), wide = band(x, px, 0.46), thin = max(band(x - 0.60, px, 0.07), band(x - 0.80, px, 0.07));
    col = mix(second(extra), tint, max(wide, thin)); rough = 0.11 + 0.05 * fine.r; bump = broad.r * 0.03 - wide * 0.012 * close; glow = col * uSunCol * 0.012 * smoothstep(-0.7, 0.4, toSun);
  } else if (kind == ${M.SWIRL}) {
    float r = length(vS), a = atan(vS.y, vS.x) * 0.15915494, x = a * 6.0 + r * 2.4, px = min(1.0, (w.x + w.y) * (1.0 / max(r, 0.12) + 2.4) * 0.8); float k = band(x, px, 0.5);
    col = mix(second(extra), tint, k); rough = 0.09 + 0.05 * fine.r; bump = broad.r * 0.04; glow = col * uSunCol * (0.014 * smoothstep(-0.7, 0.4, toSun) + 0.05 * behind);
  } else if (kind == ${M.JELLY} || kind == ${M.SUGAR}) {
    // Light goes in on the sunny side and comes out all over, most where the edge is thin.
    float thin = pow(1.0 - look, 1.6); vec3 deep = tint * tint;
    col = mix(tint, deep, 0.45) * mix(0.9, 1.08, broad.r); rough = 0.07 + 0.06 * fine.r; bump = broad.r * 0.10;
    glow = mix(deep, tint, thin) * uSunCol * (0.030 + 0.050 * smoothstep(-1.0, 0.6, toSun) + 0.16 * behind * thin) + tint * thin * 0.10;
    if (kind == ${M.SUGAR}) { vec4 grain = tri(vRest, rn, 1.7); float spark = smoothstep(0.80, 0.90, grain.b) * close, frost = 0.38 + 0.34 * fine.r; col = mix(col, vec3(0.96, 0.94, 0.92), frost * 0.55); rough = 0.62 - 0.4 * spark; bump += grain.r * 0.05 * close; glow = glow * 0.75 + vec3(1.0) * uSunCol * spark * 0.10 * smoothstep(0.55, 0.95, fract(grain.r * 7.0 + dot(v, vec3(3.1, 5.3, 4.7)))); }
  } else if (kind == ${M.WAFER}) {
    vec2 c = abs(fract(vS) - 0.5), q = smoothstep(vec2(0.36) + w, vec2(0.30) - w, c); float pit = q.x * q.y * (1.0 - smoothstep(0.5, 1.4, max(w.x, w.y)));
    col *= mix(0.86, 1.10, broad.r) * mix(1.08, 0.62, pit) * mix(1.0, 0.90, fine.r); rough = 0.82; bump = -pit * 0.34 + fine.r * 0.05;
  } else if (kind == ${M.COOKIE}) {
    float pore = smoothstep(0.16, 0.03, fine.g) * close, baked = smoothstep(0.35, 0.75, broad.r) * 0.5 + smoothstep(0.3, -0.7, n.y) * 0.5;
    col *= mix(1.16, 0.70, baked) * mix(0.90, 1.08, fine.b) * (1.0 - 0.45 * pore); rough = 0.86; bump = broad.r * 0.35 + fine.r * 0.10 - pore * 0.10; glow = tint * uSunCol * 0.010 * smoothstep(-0.5, 0.7, toSun);
  } else if (kind == ${M.CHOC}) {
    col *= mix(0.85, 1.15, broad.r); rough = 0.27 + 0.14 * fine.r; bump = broad.r * 0.08; glow = tint * vec3(1.0, 0.6, 0.45) * rim * 0.35;
  } else if (kind == ${M.FLOW}) {
    // Ropes and folds that run down the stream. Fast ones are drawn out.
    float speed = extra * 2.0, run = vS.y - t * speed; vec2 q = vec2(vS.x * 0.052, run * 0.017); float big = texture2D(tDetail, q).r, rope = texture2D(tDetail, vec2(vS.x * 0.17 + big * 0.3, run * 0.031)).a, small = texture2D(tDetail, vec2(vS.x * 0.42, run * 0.10) + big * 0.2).r;
    float high = big * 0.5 + rope * 0.4 + small * 0.12; col *= mix(0.72, 1.16, smoothstep(0.32, 0.66, high)); col = mix(col, vec3(1.0, 0.97, 0.95), smoothstep(0.62, 0.74, high) * 0.35);
    rough = 0.16 + 0.12 * small; bump = high * 1.5; glow = tint * uSunCol * (0.022 * smoothstep(-0.8, 0.5, toSun) + 0.05 * behind);
  } else if (kind == ${M.CRYSTAL}) {
    col = tint * 0.5 + 0.10; rough = 0.05 + 0.10 * fine.b; bump = fine.g * 0.05; glow = tint * (0.10 + 0.75 * rim + 0.30 * smoothstep(0.55, 0.8, broad.r)) + tint * uSunCol * 0.06 * behind;
  } else if (kind == ${M.GLOW}) {
    col = tint * 0.3; rough = 0.4; glow = tint * (0.4 + extra * 0.4) * (0.92 + 0.08 * sin(t * 2.3 + vRest.x * 0.7 + vRest.z));
  } else if (kind == ${M.TILE}) {
    vec2 c = floor(vS), f = fract(vS), e = min(f, 1.0 - f) / max(w, vec2(1e-4)); float odd = mod(c.x + c.y, 2.0), far = smoothstep(0.35, 1.0, max(w.x, w.y)), gap = (1.0 - smoothstep(0.4, 1.4, min(e.x, e.y) - 0.5)) * (1.0 - far);
    col = mix(mix(second(extra), tint, odd), mix(second(extra), tint, 0.5), far) * mix(0.93, 1.05, broad.r) * (1.0 - 0.30 * gap); rough = 0.24 + 0.10 * fine.r; bump = -gap * 0.06 + broad.r * 0.05; glow = col * uSunCol * 0.012 * smoothstep(-0.7, 0.4, toSun);
  } else if (kind == ${M.SPRINKLE}) {
    float id, far = smoothstep(0.35, 1.2, max(w.x, w.y) * 1.25), s = sticks(vS * 1.25, id) * (1.0 - far); vec3 stick = mixed(id);
    col = mix(col * mix(0.96, 1.04, broad.b), stick, s); col = mix(col, vec3(0.80, 0.55, 0.52), far * 0.16); rough = mix(0.14, 0.30, s); bump = s * 0.07 * close; glow = col * uSunCol * 0.012 * smoothstep(-0.7, 0.4, toSun);
  } else {
    metal = 1.0; rough = 0.22 + 0.16 * fine.r; col *= mix(0.86, 1.06, broad.r); glow = tint * 0.05; bump = fine.r * 0.01;
  }
`;

// A material of its own for something that moves or lights up: `more` runs after BODY and may change col, rough and glow.
export const recipe = ({ uniforms = {}, pars = '', more = '' } = {}) => ({ flat: 0, colors: true, uniforms: () => uniforms, pars: PARS + pars, body: BODY + more, light: 'vec3(0.8, 0.5, 0.5)', make: () => liteMaterial({ uniforms, pars, more }) });

export const surfaces = { candy: recipe() };

// Every full material needs to know where a corner was built, so ask for them here and not at `surface`.
const ready = new Set();
export function candy(kind = 'candy', instanced = false) {
  const m = surface(kind, instanced);
  if (ready.has(m)) return m;
  ready.add(m);
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (shader, renderer) => { before(shader, renderer); shader.vertexShader = `varying vec3 vRest, vRestN;\n${shader.vertexShader.replace('vS = uv;', 'vS = uv; vRest = position; vRestN = normal;')}`; };
  return m;
}
