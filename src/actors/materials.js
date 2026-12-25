import * as THREE from 'three';
import { detailTexture } from '../render/textures.js';
import { FABRIC_GLSL, FABS, needs } from './fabrics.js';
import { PART, PARTS } from './paint.js';
import { LIVERIES } from './skins.js';

const AMBIENT = /* glsl */ `
  // Without an environment map, metal and glass reflect the hemisphere light as a simple sky.
  vec3 skyTint(vec3 dir) {
    #if NUM_HEMI_LIGHTS > 0
      vec3 up = hemisphereLights[0].skyColor;
      vec3 down = hemisphereLights[0].groundColor;
    #else
      vec3 up = ambientLightColor + vec3(0.12);
      vec3 down = up * 0.4;
    #endif
    float h = dir.y;
    vec3 c = mix(down * 0.55, up * 1.25, smoothstep(-0.22, 0.12, h));
    return mix(c, up * 0.62, smoothstep(0.1, 0.85, h)) * 0.42;
  }
`;

const WRINKLES = /* glsl */ `
  // Cloth creases in metres. They gather at the elbows, knees and waist of the rest pose.
  float creases(vec3 p) {
    vec3 q = p * 15.0 + 1.3 * sin(p.yzx * 11.0 + 0.7);
    float a = sin(q.x + q.y * 1.6 + 1.4 * sin(q.z));
    float b = sin(q.y * 2.3 - q.z * 1.1 + 1.1 * sin(q.x * 1.4));
    vec3 j = (vec3(p.y) - vec3(1.15, 0.51, 1.08)) / vec3(0.08, 0.1, 0.05);
    float gather = 0.4 + dot(exp(-j * j), vec3(1.0, 1.0, 0.5));
    return (exp(-5.0 * a * a) * 0.6 + exp(-5.0 * b * b) * 0.5) * gather * 0.0034;
  }
`;

// A racer's own colour goes on whatever is red or blue, as bright as the paint there. `uTeam` is that colour and its strength.
export const ACCENT_GLSL = /* glsl */ `
  attribute float aPart;
  vec3 accented(vec3 c) { return mix(c, uTeam.rgb * (aPart > ${PART.left}.5 ? c.b * 0.8 : c.r * 1.15), uTeam.a); }
`;
// The whole courier: the skin's dye on each part, then the wash of a race on the pale cloth. The sand panels stay out of it.
export const DRESS_GLSL = /* glsl */ `
  ${ACCENT_GLSL}
  float shine; // light of its own
  vec3 dressed(vec3 c) {
    int part = int(aPart);
    vec4 dye = DYE(part);
    shine = max(dye.a - 1.0, 0.0);
    if (part >= ${PART.left}) return accented(c);
    vec3 own = mix(c, dye.rgb * dot(c, vec3(0.3, 0.6, 0.1)), min(dye.a, 1.0));
    return part == ${PART.shell} ? mix(own, own * uTeam.rgb * 1.3, smoothstep(0.35, 0.55, c.b) * uWash) : own;
  }
`;
// What the finest skins do, by `at`, a place on the resting body in metres, so it stays where it is however the body moves.
// part: how much of the shell, the fittings and the suit is here. Red and blue are left alone, they belong to the hooks.
const MAGIC = /* glsl */ `
  uniform int uMagic;
  varying vec3 vKind;
  float lot(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  void enchant(inout vec3 paint, inout vec3 light, vec3 at, vec3 part, float facing) {
    float rim = pow(1.0 - facing, 3.0);
    if (uMagic == 1) {
      // Sprinkles: a little rod in every other cube of air, and the shell cuts through them.
      vec3 q = at * 19.0, cell = floor(q);
      float a = lot(cell), b = lot(cell + 7.0), hue = lot(cell + 3.0);
      vec3 way = normalize(vec3(a - 0.5, b - 0.5, hue - 0.5)), d = fract(q) - 0.5 - 0.10 * way.yzx;
      d -= way * clamp(dot(d, way), -0.24, 0.24);
      float size = length(d), w = min(0.05, length(fwidth(q)) * 0.6);
      vec3 candy = hue < 0.30 ? vec3(1.0, 0.60, 0.03) : hue < 0.58 ? vec3(0.02, 0.62, 0.42) : hue < 0.84 ? vec3(0.93, 0.13, 0.42) : vec3(0.42, 0.20, 0.82);
      paint = mix(paint, candy, smoothstep(0.17 + w, 0.17 - w, size) * step(0.22, b) * part.x);
    } else if (uMagic == 2) {
      // A pulse runs up everything that is lit, and wakes fine lines on the black shell as it passes.
      float beat = smoothstep(0.55, 1.0, sin(at.y * 5.5 - uTick * 3.4)), line = at.y * 85.0, w = fwidth(line);
      light *= 1.0 + part.y * (1.7 * beat - 0.35);
      light += vec3(1.0, 0.10, 0.72) * (0.10 + 1.1 * beat) * smoothstep(0.12 + w, 0.12 - w, abs(fract(line) - 0.5)) * (1.0 - smoothstep(0.25, 0.7, w)) * part.x * 0.75;
    } else if (uMagic == 3) {
      // Small lamps in the skin, as fish of the deep have them. Each breathes in its own time.
      vec3 q = at * 30.0, cell = floor(q);
      float a = lot(cell), size = length(fract(q) - 0.5 - 0.25 * (vec3(a, lot(cell + 5.0), lot(cell + 9.0)) - 0.5));
      float lamp = step(0.62, a) * (0.25 + 0.75 * pow(0.5 + 0.5 * sin(uTick * (0.7 + a) + a * 40.0), 2.0));
      light += vec3(0.10, 1.0, 0.72) * (1.6 * smoothstep(0.20, 0.06, size) + 0.30 * smoothstep(0.42, 0.10, size)) * lamp * (part.x + part.z);
      light += vec3(0.02, 0.42, 0.36) * rim * (part.x + part.z);
    } else if (uMagic == 4) {
      // Glass from a volcano. Something still glows in the cracks.
      vec3 q = at * vec3(9.0, 7.0, 9.0) + 0.55 * sin(at.yzx * 23.0) + 0.25 * sin(at.zxy * 51.0);
      float crack = min(abs(sin(q.x + 1.7 * sin(q.y))), abs(sin(q.y * 1.3 + 1.9 * sin(q.z)))), heat = 0.55 + 0.45 * sin(uTick * 1.3 + at.y * 7.0);
      light += (vec3(1.0, 0.05, 0.07) * smoothstep(0.16, 0.0, crack) * 0.30 + vec3(1.0, 0.24, 0.08) * smoothstep(0.045, 0.0, crack)) * heat * part.x;
      light += vec3(0.55, 0.03, 0.07) * rim * (part.x + part.z);
    } else if (uMagic == 5) {
      // The coat goes from noon at the shoulders to sunset at the hem. The suit under it boils like the face of a star, and
      // every few seconds the sun comes up once more.
      float low = smoothstep(1.30, 0.62, at.y) * part.x, dawn = smoothstep(0.16, 0.0, abs(at.y - mix(-0.5, 2.6, fract(uTick * 0.21))));
      paint = mix(paint, mix(vec3(0.74, 0.15, 0.006), vec3(0.34, 0.010, 0.004), smoothstep(1.00, 0.70, at.y)), low);
      vec3 q = at * vec3(16.0, 12.0, 16.0) + vec3(0.0, -uTick * 0.35, 0.0);
      q += 0.9 * sin(q.yzx * 1.3 + uTick * 0.25);
      vec3 near = abs(sin(q));
      float seam = min(near.x, min(near.y, near.z));
      light += (vec3(0.50, 0.07, 0.004) * (0.35 + 0.65 * smoothstep(0.55, 0.0, seam)) + vec3(1.0, 0.50, 0.09) * smoothstep(0.11, 0.0, seam)) * part.z;
      light += vec3(0.95, 0.20, 0.012) * low * 0.42 + vec3(1.0, 0.34, 0.05) * rim * 0.8 * (part.x + part.y) + vec3(1.0, 0.72, 0.30) * dawn * 0.65 * (part.x + part.y);
    } else if (uMagic == 6) {
      // A film as thin as on a soap bubble: which colour comes back depends on where you stand.
      vec3 film = 0.5 + 0.5 * cos(6.2832 * (facing * 1.1 + at.y * 0.75 + at.x * 0.5 + vec3(0.0, 0.33, 0.67) + 0.04 * sin(uTick * 0.7)));
      float coat = part.x + part.y;
      paint = mix(paint, film * 1.05, 0.62 * coat);
      light += film * (0.06 + 0.55 * rim) * coat;
    }
  }
`;
// What one courier wears. Rivals on Low share a draw and look theirs up instead.
export const WORN_GLSL = /* glsl */ `
  uniform vec4 uTeam, uDye[${PARTS.length}];
  uniform float uWash;
  #define DYE(part) uDye[part]
`;
const noTeam = () => ({ value: new THREE.Vector4(0, 0, 0, 0) });

// A clear layer on top of whatever is below, and lamps that only shine on couriers.
const LAYERS = /* glsl */ `
  float coat = 0.0, sheen = 0.0;
  vec3 coatNormal, coatLight = vec3(0.0);
  void lit(const in IncidentLight light, const in vec3 at, const in vec3 n, const in vec3 view, const in vec3 clear, const in PhysicalMaterial material, inout ReflectedLight reflected) {
    RE_Direct_Physical(light, at, n, view, clear, material, reflected);
    if (coat < 0.01) return;
    vec3 between = normalize(light.direction + view);
    float nl = saturate(dot(coatNormal, light.direction)), nv = saturate(dot(coatNormal, view)), f = 0.04 + 0.96 * pow(1.0 - saturate(dot(view, between)), 5.0);
    coatLight += light.color * nl * f * V_GGX_SmithCorrelated(0.012, nl, nv) * min(D_GGX(0.012, saturate(dot(coatNormal, between))), 60.0);
  }
  #undef RE_Direct
  #define RE_Direct lit
`;

/** Body material. aSurf carries roughness, metalness, glow and baked occlusion per vertex, aPart what to dye it as, aFab what it is made of. */
export function createBodyMaterial() {
  const { dye, finish, fx } = LIVERIES.courier;
  const uniforms = {
    uGlow: { value: 1 }, uRim: { value: 0.5 }, uDetail: { value: 0 }, uTeam: noTeam(), uAura: { value: 0 }, uWash: { value: 0 }, uDye: { value: dye }, uFinish: { value: finish },
    uMagic: { value: 0 }, uFx: { value: fx }, uTick: { value: 0 }, uStudio: { value: 0 }, tGrain: { value: null },
  };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  material.onBeforeCompile = (shader) => {
    uniforms.tGrain.value ??= detailTexture();
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aSurf, aFab;\nvarying vec4 vSurf, vRest, vFab;\nvarying vec3 vRestN, vKind;\nuniform vec3 uFinish[${PARTS.length}];\n${WORN_GLSL + DRESS_GLSL}`)
      .replace('#include <color_vertex>', `
        vColor = dressed(color);
        // Cloth stays cloth under any finish, so a golden coat keeps its folds.
        vRest = vec4(position, smoothstep(0.45, 0.7, aSurf.x) * (1.0 - aSurf.y));
        vRestN = normal;
        vFab = aFab;
        int worn = int(aPart);
        vKind = vec3(worn == ${PART.shell}, worn == ${PART.metal} || worn == ${PART.trim}, worn == ${PART.suit});
        vec3 finish = uFinish[worn];
        vSurf = vec4(aSurf.x * finish.x, clamp(aSurf.y + finish.y, 0.0, 1.0), aSurf.z * finish.z + shine, aSurf.w);`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vSurf, vRest;\nuniform vec4 uTeam;\nuniform float uGlow, uRim, uDetail, uAura, uStudio;\n${FABRIC_GLSL}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${AMBIENT}\n${WRINKLES}\n${LAYERS}\n${MAGIC}`)
      .replace('#include <roughnessmap_fragment>', `
        int kind = int(vFab.z + 0.001);
        float twist = fract(vFab.z + 0.001);
        vec3 at = vRest.xyz;
        qx = dFdx(vFab.xy); qy = dFdy(vFab.xy); ax = dFdx(at); ay = dFdy(at);
        lay = abs(vRestN); lay *= lay * lay; lay *= lay; lay /= lay.x + lay.y + lay.z + 1e-5;
        // A pixel, counted in cells of the pattern.
        float cell = max(length(vec2(qx.x, qy.x)), length(vec2(qx.y, qy.y)));
        vec4 broad = grain(at, 2.6);
        float fine = grain(at + 0.2, 11.0).b;
        float folds = vRest.w * float(${['plain', 'cloth', 'knit', 'cosmos'].map((name) => `kind == ${FABS[name].id}`).join(' || ')}) * (1.0 + 0.55 * uDetail);
        // The slope is taken from one pixel on, not from the next pixel's answer, or relief would come in blocks of four.
        float hx = 0.0, hy = 0.0, h = 0.0;
        for (int i = 0; i < 3; i++) {
          vec3 p = at + (i == 0 ? ax : i == 1 ? ay : vec3(0.0));
          float high = relief(kind, twist, vFab.xy + (i == 0 ? qx : i == 1 ? qy : vec2(0.0)), p, cell) + creases(p) * folds;
          if (i == 0) hx = high; else if (i == 1) hy = high; else h = high;
        }
        Stuff stuff = Stuff(diffuseColor.rgb, vec3(0.0), vSurf.x, vSurf.y, 0.0, 0.0, 0.0);
        vec3 through = inverseTransformDirection(-normalize(vViewPosition), viewMatrix);
        dressUp(kind, twist, vFab.xy, at, broad, fine, vFab.w, vSurf.w, normalize(through + vRestN * 0.16), stuff);
        diffuseColor.rgb = stuff.color;
        float cloth = vRest.w;
        float mottle = broad.r * 2.0 - 1.0;
        float roughnessFactor = clamp(stuff.rough, 0.04, 1.0);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = stuff.metal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        coat = stuff.coat; sheen = stuff.sheen; coatNormal = normal;
        vec3 px = dFdx(-vViewPosition);
        vec3 py = dFdy(-vViewPosition);
        vec3 rx = cross(py, normal);
        vec3 ry = cross(normal, px);
        float det = dot(px, rx);
        normal = normalize(abs(det) * normal - sign(det) * ((hx - h) * rx + (hy - h) * ry));
        coatNormal = normalize(mix(coatNormal, normal, 0.35));`)
      .replace('#include <emissivemap_fragment>', `
        // Only the visor is this smooth. It darkens toward the brow and glows from the cheeks up.
        float glass = 1.0 - smoothstep(0.08, 0.13, vSurf.x);
        float brow = smoothstep(1.61, 1.71, vRest.y);
        diffuseColor.rgb *= mix(1.0, mix(1.0, 0.22, brow), glass);
        totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * mix(uGlow, 1.0, glass) + stuff.glow * (0.45 + 0.75 * uGlow);
        if (uMagic > 0) enchant(diffuseColor.rgb, totalEmissiveRadiance, vRest.xyz, vKind, saturate(dot(normal, normalize(vViewPosition))));`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        if (stuff.shift > 0.0) {
          // Thin layers take one colour out of the light after the other as they are seen more from the side.
          float turn = saturate(dot(normal, normalize(vViewPosition)));
          vec3 film = 0.5 + 0.5 * cos(TAU * (turn * 0.9 + vec3(0.05, 0.38, 0.70)));
          material.specularColor = mix(material.specularColor, material.specularColor * 0.6 + film * (0.10 + 0.55 * diffuseColor.rgb), stuff.shift);
          material.diffuseColor *= mix(vec3(1.0), 0.72 + 0.62 * film, stuff.shift * (1.0 - turn));
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0 && defined(HAS_MEMBRANE)
          // Light from behind comes through thin skin.
          if (kind == ${FABS.membrane.id}) reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * saturate(dot(-normal, directionalLights[0].direction)) * 0.55;
        #endif
        // The dressing room has lamps of its own: one before the courier, and two behind that draw the outline.
        if (uStudio > 0.0) {
          directLight.visible = true;
          directLight.direction = vec3(-0.4224, 0.5531, 0.7180); directLight.color = vec3(1.0, 0.95, 0.88) * 0.32 * uStudio;
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          directLight.direction = vec3(0.8165, 0.3170, -0.4826); directLight.color = vec3(0.72, 0.86, 1.0) * 1.9 * uStudio;
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          directLight.direction = vec3(-0.7596, 0.4120, -0.5032); directLight.color = vec3(1.0, 0.80, 0.62) * 1.5 * uStudio;
          RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        }`)
      .replace('#include <aomap_fragment>', `
        float ao = vSurf.w;
        vec3 aoTint = mix(vec3(ao), vec3(1.0), diffuseColor.rgb * (1.0 - ao) * 0.5);
        float facing = saturate(dot(normal, geometryViewDir)), slant = 1.0 - saturate(dot(coatNormal, geometryViewDir));
        vec3 bounce = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix), polish;
        #ifdef USE_ENVMAP
          polish = coat > 0.01 ? getIBLRadiance(geometryViewDir, coatNormal, 0.09) : vec3(0.0);
        #else
          polish = skyTint(inverseTransformDirection(reflect(-geometryViewDir, coatNormal), viewMatrix));
          reflectedLight.indirectSpecular += skyTint(bounce) * (EnvironmentBRDF(normal, geometryViewDir, material.specularColor, material.specularF90, material.roughness)
            + glass * (0.22 + 0.7 * pow(1.0 - facing, 3.0)));
        #endif
        reflectedLight.indirectDiffuse *= aoTint;
        reflectedLight.indirectSpecular *= ao;
        reflectedLight.directDiffuse *= mix(vec3(1.0), aoTint, 0.45);`)
      .replace('#include <opaque_fragment>', `
        // Dark parts pick up sky light at the edge. Light parts deepen there, so both hold their outline.
        float edge = pow(1.0 - facing, 3.0);
        float lum = dot(material.diffuseColor, vec3(0.3, 0.6, 0.1));
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        outgoingLight *= 1.0 - edge * 0.42 * smoothstep(0.35, 0.8, lum) * (1.0 - sheen * 0.8);
        outgoingLight += skyTint(worldN) * edge * uRim * ao * (1.0 - smoothstep(0.3, 0.75, lum)) * (0.65 + 0.35 * worldN.y);
        // Fine hairs stand out against the light behind them.
        outgoingLight += (material.diffuseColor * 0.8 + 0.05) * (irradiance + iblIrradiance + reflectedLight.directDiffuse * 1.5) * pow(1.0 - facing, 2.2) * sheen * 0.42 * ao;
        float gloss = coat * (0.04 + 0.96 * pow(slant, 5.0));
        outgoingLight = outgoingLight * (1.0 - gloss) + polish * gloss * ao + coatLight * coat * mix(1.0, ao, 0.5);
        // Rivals carry a lit outline in their colour, stronger the smaller they get, so they stay people and not name tags.
        outgoingLight += uTeam.rgb * uAura * (pow(1.0 - facing, 1.6) * 1.5 + 0.10) * smoothstep(12.0, 70.0, length(vViewPosition));
        if (uDetail > 0.5) {
          vec3 ray = bounce;
          float horizon = exp(-abs(ray.y - 0.08) * 14.0);
          float glint = pow(max(dot(ray, normalize(vec3(0.38, 0.48, -0.78))), 0.0), 110.0);
          vec3 reflection = skyTint(ray) * (0.12 + 0.32 * horizon + 0.35 * edge);
          outgoingLight += glass * (reflection + vec3(1.8, 1.55, 1.1) * glint);
          outgoingLight += skyTint(worldN) * (cloth * pow(1.0 - facing, 1.8) * 0.24 + 0.16 * vSurf.y);
          outgoingLight *= 1.0 + cloth * 0.07 * mottle;
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'courier-body';
  material.userData.uniforms = uniforms;
  /** Tells the shader what the body is made of. */
  material.userData.suit = (kinds) => {
    const defines = { STANDARD: '', ...needs(kinds) };
    if (Object.keys(defines).join() === Object.keys(material.defines).join()) return;
    material.defines = defines;
    material.needsUpdate = true;
  };
  return material;
}

// The patterns of the scarf, numbered as SCARVES in net/looks.js. p: x across from -1 to 1, y metres from the free end.
// e: a pixel, in the same units. Pale thread stays under a third of the cloth, so from far off it is still red, blue or the racer's.
export const WEAVES = /* glsl */ `
  uniform int uWeave;
  uniform float uTime;
  float within(float d, float size, float e) { return smoothstep(size + e, size - e, d); }
  float lot(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // Where across the cloth a bolt of lightning is, this far from its end. It goes over slowly and comes back at once.
  float jag(float y) {
    float row = floor(y / 0.23), at = y / 0.23 - row, from = -0.18 - 0.34 * lot(vec2(row, 1.0)), over = 0.18 + 0.34 * lot(vec2(row, 2.0)), to = -0.18 - 0.34 * lot(vec2(row + 1.0, 1.0));
    return at < 0.7 ? mix(from, over, at / 0.7) : mix(over, to, (at - 0.7) / 0.3);
  }
  // x: pale thread, y: the same cloth in a deeper shade
  vec2 weave(vec2 p, vec2 e) {
    float x = abs(p.x);
    // One stripe down the middle, and a fine one on either side in the shade beside it.
    if (uWeave == 2) return vec2(max(within(x, 0.17, e.x), within(abs(x - 0.5), 0.045, e.x)), within(abs(x - 0.5), 0.17, e.x));
    if (uWeave == 3) {
      vec2 q = vec2(p.x * 2.2, p.y / 0.056), side = 0.5 - abs(fract(q) - 0.5);
      vec2 crisp = smoothstep(vec2(0.0), e * vec2(2.2, 1.0 / 0.056), side);
      float square = mix(0.5, mod(floor(q.x) + floor(q.y), 2.0), min(crisp.x, crisp.y)), pale = smoothstep(0.62, 0.30, p.y);
      return square * vec2(pale, 1.0 - pale);
    }
    if (uWeave == 4) {
      float row = p.y / 0.078, w = max(e.x * 0.085, e.y);
      vec2 at = vec2((fract(p.x * 0.75 + 0.5 * mod(floor(row), 2.0)) - 0.5) * 0.113, (fract(row) - 0.5) * 0.078);
      return vec2(within(length(at), 0.019, w), 0.0);
    }
    // Around the fire a racer's own colour goes deeper.
    if (uWeave == 5) return vec2(0.0, 0.62 * uTeam.a * smoothstep(1.5, 0.4, p.y));
    // Arrows down to the free end, each on a shadow.
    if (uWeave == 6) {
      float row = (p.y - x * 0.07) / 0.13, off = abs(fract(row) - 0.5) * 0.13, w = e.y + e.x * 0.07;
      return vec2(within(off, 0.018, w), within(off, 0.036, w));
    }
    if (uWeave == 7) return vec2(0.0, 0.7 * smoothstep(0.75, 0.15, abs(p.x - jag(p.y))));
    // The night comes down over the free end. One star in four is a big one with rays, and all of them come and go.
    if (uWeave == 8) {
      vec2 q = vec2(p.x * 2.6, p.y / 0.06), cell = floor(q);
      float a = lot(cell), b = lot(cell + 5.0), big = step(0.75, b), w = max(e.x * 0.12, e.y);
      vec2 d = (fract(q) - 0.5 - 0.3 * vec2(cos(a * 40.0), sin(a * 40.0)) * (1.0 - big)) * vec2(0.047, 0.06);
      float star = max(within(length(d), mix(0.0035, 0.0055, big), w), big * within(min(abs(d.x), abs(d.y)) + 0.10 * length(d), 0.0016, w * 0.6) * within(length(d), 0.021, w));
      return vec2(star * step(0.3, a) * (0.55 + 0.45 * sin(uTime * (0.8 + 2.2 * a) + b * 40.0)), 0.82 * smoothstep(2.1, 0.7, p.y));
    }
    return vec2(0.0);
  }
  // Five tongues that lick up the cloth from its free end. x: the flame, y: its hot heart
  vec2 blaze(vec2 p, vec2 e) {
    vec2 fire = vec2(0.0);
    for (int i = 0; i < 5; i++) {
      float k = float(i), tip = 0.72 + 0.74 * fract(k * 0.618 + 0.31), x = abs(p.x - (k * 0.4 - 0.8) - 0.17 * sin(p.y * 8.0 + k * 2.4) * smoothstep(0.1, 0.7, p.y));
      vec2 up = clamp((tip * vec2(1.0, 0.55) - p.y) / vec2(0.62, 0.4), 0.0, 1.0);
      // Past its tip a tongue is thinner than nothing, or a line would run on to the neck.
      fire = max(fire, smoothstep(vec2(e.x), vec2(-e.x), x - vec2(0.31, 0.16) * pow(up, vec2(0.8)) + 0.5 * step(up, vec2(0.0))));
    }
    return fire;
  }
  // White thread runs down to a prism and leaves it in all its colours. rgb: which, a: how much
  vec4 parted(vec2 p, vec2 e) {
    float x = abs(p.x), glass = (0.82 - p.y) / 0.17, fan = clamp((0.65 - p.y) / 0.5, 0.0, 1.0), wide = mix(0.24, 0.84, fan);
    float beam = within(x, 0.05, e.x) * smoothstep(0.80, 0.82, p.y) * smoothstep(2.7, 1.3, p.y);
    float edge = glass > 0.0 && glass < 1.0 ? max(within(abs(x - 0.40 * glass), 0.045, e.x + 2.4 * e.y), within(1.0 - glass, 0.09, e.y / 0.17) * step(x, 0.42)) : 0.0;
    float rays = step(p.y, 0.65) * within(x, wide, e.x), hue = clamp((p.x / wide + 1.0) * 0.5, 0.0, 1.0) * 0.80;
    vec3 ray = clamp(abs(fract(hue + vec3(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    return vec4(mix(vec3(0.94, 0.90, 0.82), 0.10 + 0.90 * ray, rays), max(max(beam, edge), rays * 0.94));
  }
  // Woven bands or another pattern on cloth of this colour, up to the hem. light: what already shines on that colour
  vec3 patterned(vec3 color, vec2 p, vec3 light, out vec2 fire) {
    float rim = abs(p.x), at = p.y - rim * 0.045, px = fwidth(p.y) + 1e-5, inside = 1.0 - smoothstep(0.86, 0.9, rim);
    vec2 e = vec2(fwidth(p.x) + 1e-5, px), woven = weave(p, e);
    fire = uWeave == 5 ? blaze(p, e) : vec2(0.0);
    if (uWeave == 7) fire = vec2(within(abs(p.x - jag(p.y)), 0.17, e.x + 5.0 * e.y), within(abs(p.x - jag(p.y)), 0.075, e.x + 5.0 * e.y));
    float bands = uWeave > 0 ? woven.x : smoothstep(0.022 + px, 0.022, abs(at - 0.3)) + smoothstep(0.009 + px, 0.009, abs(at - 0.36)) + smoothstep(0.009 + px, 0.009, abs(at - 0.24));
    // Red burns orange, as fire does. A racer's own colour only burns lighter, or copper would pass for amber.
    vec3 deep = color * 0.36, hot = color * 1.15 + mix(vec3(0.12, 0.26, 0.02), vec3(0.05), uTeam.a) * light;
    vec3 heart = color * 0.9 + mix(vec3(0.52, 0.62, 0.26), vec3(0.24), uTeam.a) * light;
    color = mix(color, deep, woven.y * inside);
    color = mix(mix(color, hot, fire.x * inside), heart, fire.y * inside);
    if (uWeave == 9) { vec4 ray = parted(p, e); color = mix(color, ray.rgb * light, ray.a * inside); }
    return mix(color, vec3(0.86, 0.78, 0.63) * light, min(1.0, bands) * inside);
  }
`;

/** Scarf cloth. Light passes through it, and it glows from within as flow rises. */
export function createClothMaterial() {
  const uniforms = { uGlow: { value: 0 }, uTeam: noTeam(), uWeave: { value: 0 }, uTime: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec2 aCloth;\nvarying vec2 vCloth;\nuniform vec4 uTeam;\n${ACCENT_GLSL}`)
      .replace('#include <color_vertex>', 'vColor = accented(color);\nvCloth = aCloth;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCloth;\nuniform vec4 uTeam;\nuniform float uGlow;\n' + WEAVES)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // aCloth: x across from -1 to 1, y metres from the free end. A pattern, and a stitched hem.
        vec2 fire;
        float hem = smoothstep(0.86, 0.9, abs(vCloth.x));
        float thread = (0.5 + 0.5 * sin(vCloth.y * 700.0)) * smoothstep(0.004, 0.001, fwidth(vCloth.y) + 1e-5);
        diffuseColor.rgb = patterned(diffuseColor.rgb, vCloth, vec3(1.0), fire);
        diffuseColor.rgb *= mix(1.0, 0.62, hem) * (1.0 - 0.06 * thread);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float through = saturate(dot(-normal, directionalLights[0].direction));
          reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * through * 0.36;
        #endif`)
      .replace('#include <opaque_fragment>', `
        float sheen = pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.5);
        outgoingLight += diffuseColor.rgb * (0.02 + 0.22 * fire.x + sheen * 0.16 + uGlow * (0.3 + 1.1 * sheen));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'courier-cloth';
  material.userData.uniforms = uniforms;
  return material;
}

/** Lays down the ghost's depth first, so its inner parts do not show through each other. */
export function createGhostDepthMaterial() {
  return new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
}

/** Ghost replay material: a lit outline with a soft body, for both the courier and its scarf. */
export function createGhostMaterial() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(0x1f8df0) } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vN = normalMatrix * objectNormal;
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float edge = pow(1.0 - facing, 1.8);
        gl_FragColor = vec4(uColor * (0.75 + 0.35 * facing) + vec3(0.75, 1.15, 1.35) * edge, 0.52 + edge * 0.36);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return material;
}
