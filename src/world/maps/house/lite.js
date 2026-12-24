import * as THREE from 'three';
import { RANGE, STAINED_GLSL, SUN_GLSL } from './daylight.js';
import { M } from './kit.js';
import { LAYER as L, MOST } from './stuff.js';

// The house on Low and Ultra Low. The light is in the picture anyway, so all that is left is one read of what a face is
// made of, a few drawn lines and no mirrors.
const SPANS = {
  [M.PAINT]: [L.plaster, 42, 42], [M.BOARDS]: [L.boards, 0, 0], [M.WOOD]: [L.wood, 34, 120], [M.CLOTH]: [L.weave, 15, 15], [M.RUG]: [L.wool, 30, 30], [M.PAPER]: [L.paper, 40, 40], [M.GLOSS]: [L.smooth, 50, 50], [M.METAL]: [L.metal, 34, 34],
  [M.TILE]: [L.smooth, 50, 50], [M.STONE]: [L.stone, 96, 96], [M.GLOW]: [L.smooth, 50, 50], [M.LEAF]: [L.leaf, 1, 1], [M.ART]: [L.smooth, 50, 50], [M.PANEL]: [L.plaster, 42, 42], [M.BRICK]: [L.brick, 72, 72], [M.LACQUER]: [L.smooth, 50, 50],
};
const table = Array.from({ length: 16 }, (_, i) => `vec3(${(SPANS[i] ?? [L.smooth, 50, 50]).map((x) => x.toFixed(1)).join(', ')})`).join(', ');

// Works out, from what a corner is made of, where to look in the stack of materials: `s / q.yz` on layer `q.x`.
export const SPANS_GLSL = /* glsl */ `
        const vec3 SPAN[16] = vec3[16](${table});
        int kind = int(aMat.x + 0.5); float size = floor(aMat.w + 0.5), seed = aMat.y / 255.0; vec3 q = SPAN[kind];
        if (kind == ${M.BOARDS}) q.yz = vec2(size * 8.0, size * 32.0);
        else if (kind == ${M.CLOTH} && size > 0.5) q = vec3(${L.gingham}.0, 26.0, 26.0);
        else if (kind == ${M.RUG} && size > 0.5) q = vec3(size > 1.5 ? ${L.runner}.0 : ${L.rug}.0, 1.0, 1.0);
        else if (kind == ${M.TILE} && size > 0.5 && size < 1.5) q = vec3(${L.encaustic}.0, 44.0, 44.0);
        else if (kind == ${M.PANEL} && size > 100.0) q = vec3(${L.wallpaper}.0, 62.0, 62.0);
        vec2 s = uv; if (kind == ${M.WOOD}) s += seed * vec2(97.0, 311.0);`;

export function liteMaterial(flat, shared) {
  return new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: /* glsl */ `
      attribute vec4 aMat, aCol; attribute vec2 aLight; varying vec3 vTint, vUvw; varying vec2 vS, vLight; varying float vFace; varying vec3 vP; flat varying vec3 vKind;
      ${SUN_GLSL}
      void main() {
        ${SPANS_GLSL}
        vS = uv; vLight = aLight; vTint = aCol.rgb * aCol.rgb; vP = position; vKind = vec3(aMat.x, size, aMat.z / 255.0); vUvw = vec3(s / q.yz, q.x);
        // Curved metal and lacquer catch the windows on their upper halves.
        vFace = max(dot(normal, SUN_DIR), 0.0); vec4 mv = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      precision mediump sampler2DArray; varying vec3 vTint, vUvw, vP; varying vec2 vS, vLight; varying float vFace; flat varying vec3 vKind; uniform sampler2DArray tStuff; uniform sampler2D tBaked, tArt; uniform float uEye;
      ${SUN_GLSL} ${flat ? '' : STAINED_GLSL}
      float ruled(float x, float step_, float half_, float w) { float d = abs(fract(x / step_ + 0.5) - 0.5) * step_; return smoothstep(half_ + w, max(0.0, half_ - w), d) * min(1.0, half_ * 2.0 / max(w, 1e-4) + 0.25); }
      void main() {
        int kind = int(vKind.x + 0.5); float size = vKind.y; vec4 lit = texture2D(tBaked, vLight); vec3 around = lit.rgb * lit.rgb * ${RANGE.toFixed(1)}; around = around / (1.0 + 0.20 * max(0.0, dot(around, vec3(0.33)) - 2.2)) + vec3(0.110, 0.098, 0.088);
        // Bright, but not so bright that a coloured bulb turns white.
        if (kind == ${M.GLOW}) { vec3 lit = vTint * size * 0.4; gl_FragColor = vec4(lit * min(1.0, 0.85 / max(lit.r, max(lit.g, lit.b))) * uEye, 1.0); return; }
        vec3 share = texture(tStuff, vUvw).rgb; share *= share * ${MOST.toFixed(1)}; vec3 col = vTint * share;
        if (kind == ${M.WOOD} && size > 0.5) col = vTint * mix(vec3(1.0), share, 0.28);
        else if (kind == ${M.ART}) { vec2 cell = vec2(mod(size, 4.0), floor(size / 4.0)); col = texture2D(tArt, (cell + clamp(vec2(vS.x, 1.0 - vS.y), 0.006, 0.994)) / 4.0).rgb; col *= col; }
        else if (kind == ${M.PANEL} && size < 20.0) col *= 1.0 - 0.55 * ruled(vS.x, size, 0.16, fwidth(vS.x));
        else if (kind == ${M.PANEL} && size < 100.0) { float high = size < 35.0 ? 74.0 : 66.0; vec2 q = vec2(abs(fract(vS.x / size) - 0.5) * size, abs(vS.y - high * 0.54)), e = vec2(size * 0.5 - 5.0, high * 0.5 - 13.0) - q; float d = min(e.x, e.y), w = fwidth(vS.x) + 0.2; col *= 1.0 - 0.45 * smoothstep(0.8 + w, 0.8, abs(d - 0.8)) * min(1.0, 1.4 / w); }
        else if (kind == ${M.TILE} && size > 1.5) { vec2 id = floor(vS / 34.0); col = mix(col, vec3(0.070, 0.115, 0.095), mod(id.x + id.y, 2.0)); }
        else if (kind == ${M.TILE} && size < 0.5) { float w = fwidth(vS.y), row = floor(vS.y / 7.5); col *= 1.0 - 0.35 * max(ruled(vS.y, 7.5, 0.26, w), ruled(vS.x + 7.5 * mod(row, 2.0), 15.0, 0.26, w)); }
        else if (kind == ${M.PAPER} && size > 0.5) col *= 0.9;
        vec3 sun = SUN_E * vFace * lit.a;
        ${flat ? 'if (vP.z < -640.0 && vP.x > -200.0) sun *= vec3(0.62, 0.42, 0.30);' : 'if (lit.a * vFace > 0.01 && vP.z < -560.0 && vP.z > -1012.0) sun *= throughGlass(vP, SUN_DIR, 1.2);'}
        vec3 c = col * (around + sun) / 3.14159265;
        if (kind == ${M.METAL}) c = c * 1.5 + col * 0.05; else if (kind == ${M.LACQUER}) c += around * 0.022; else if (kind == ${M.BOARDS} || kind == ${M.GLOSS}) c += around * 0.012 * vKind.z;
        gl_FragColor = vec4(c * uEye, 1.0);
      }`,
  });
}
