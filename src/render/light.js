import * as THREE from 'three';
import { PLAIN_FABRIC_GLSL } from '../actors/fabrics.js';
import { PARTS } from '../actors/paint.js';
import { ACCENT_GLSL, DRESS_GLSL, WEAVES, WORN_GLSL } from '../actors/materials.js';
import { ATMOS, LIGHT_AIR_GLSL } from './atmosphere.js';
import { LIVE_GLSL, surfaceUniforms } from './surfaces.js';
import { detailTexture } from './textures.js';

// Vertex lighting keeps the same palette while endless blends between biomes.
const colour = {
  terrain: 'mix(uRockA,uRockB,t)',
  rock: 'mix(uRockA,uRockB,t)',
  basalt: 'mix(uRockA,uRockB,t)',
  basaltRock: 'mix(uRockA,uRockB,t)',
  cave: 'mix(uRockA,uRockB,t) * 0.9 + vec3(0.02,0.06,0.12)',
  marble: 'mix(uMarbleDark,uMarble,t)',
  statue: 'mix(uMarbleDark,uMarble,t)',
  copper: 'mix(vec3(0.75,0.34,0.12),vec3(0.13,0.35,0.36),t)',
  gold: 'vec3(1.0,0.58,0.17)',
  glow: 'uGlowCol * uGlowCol * (1.7 + 1.8 * t)',
  steel: 'mix(vec3(0.13,0.15,0.17),vec3(0.27,0.14,0.08),t*t)',
  bronze: 'mix(vec3(0.40,0.23,0.11),vec3(0.16,0.17,0.13),t*t)',
  brass: 'vec3(0.8,0.5,0.2)',
  sign: 'vec3(0.80,0.42,0.07) * (0.20 + 0.80 * livePower(p.xyz))',
  thorn: 'vec3(1.6,0.055,0.23)',
  crystal: 'mix(vec3(0.12,0.8,1.7),vec3(0.83,0.23,1.8),t)',
  bark: 'vec3(0.28,0.15,0.07)',
  grass: 'mix(uGrassA,uGrassB,t) * (0.5 + 0.65 * position.y)',
  leaf: 'mix(uLeafA,uLeafB,t) * color.r',
  whale: 'mix(vec3(0.16,0.52,0.66),vec3(0.018,0.09,0.18),smoothstep(-0.6,0.2,n.y))',
  plain: 'vec3(0.47,0.34,0.22)',
  painted: 'color.rgb',
  body: 'dressed(color.rgb)',
  cloth: 'accented(color.rgb)',
};

// How a surface looks on Low: a GLSL colour from `p` (world position), `n` (normal) and `t` (0..1 noise).
// `make(flat)` builds a whole material instead.
const BRIGHT = new Set(['glow', 'thorn', 'crystal', 'sign']);
const TEXTURED = new Set(['terrain', 'rock', 'basalt', 'basaltRock', 'cave', 'marble', 'statue']);
const MAKERS = new Map();
export function registerLight(kind, glsl, { bright = false, textured = false, make = null } = {}) {
  colour[kind] = glsl;
  if (make) MAKERS.set(kind, make);
  if (bright) BRIGHT.add(kind);
  if (textured) TEXTURED.add(kind);
}

// Rock lies in beds, basalt stands in columns: the one texture read is stretched along them.
const ALONG = { terrain: [0.0125, 0.036], rock: [0.0125, 0.036], basaltRock: [0.0125, 0.036], cave: [0.0125, 0.036], basalt: [0.055, 0.009] };
const GRAIN = {
  rock: `mix(vec3(0.68,0.58,0.53), vec3(1.46,1.27,1.05), smoothstep(0.34,0.64,g.r)) * (0.78 + 0.44*g.b) * mix(0.70,1.0,smoothstep(0.08,0.30,g.g))`,
  basalt: `(0.50 + 0.85*smoothstep(0.30,0.70,g.r)) * (0.82 + 0.36*g.b)`,
  other: `0.54 + 0.6*g.r + 0.19*g.b + 0.14*g.g`,
};

const materials = new Map();
const originals = new WeakMap();
let texture;
export function lightTexture() {
  if (!texture) {
    texture = detailTexture().clone();
    texture.anisotropy = 1;
    texture.needsUpdate = true;
  }
  return texture;
}

// Rivals are drawn in one go: `aWho` picks each one's place, colour, dyes, crest and row of bones.
// Their crests are all in the mesh, `aCrest` counts them from 1, and those that somebody else wears shrink to nothing.
const CROWD = {
  pars: /* glsl */ `
      attribute float aWho;
      uniform vec4 uAt[SEATS], uTeams[SEATS];
      vec4 uTeam;
      float uWash;`,
  body: /* glsl */ `
      attribute float aCrest;
      uniform vec4 uDyes[SEATS * ${PARTS.length}];
      uniform vec3 uFxs[SEATS * 2];
      uniform float uCrests[SEATS];
      #define DYE(part) uDyes[int(aWho) * ${PARTS.length} + part]
      #define FX(i) uFxs[int(aWho) * 2 + i]`,
  bones: /* glsl */ `
      uniform highp sampler2D tBones;
      const mat4 bindMatrix = mat4(1.0), bindMatrixInverse = mat4(1.0);
      mat4 getBoneMatrix(float bone) {
        ivec2 at = ivec2(int(bone) * 3, int(aWho));
        return transpose(mat4(texelFetch(tBones, at, 0), texelFetch(tBones, at + ivec2(1, 0), 0), texelFetch(tBones, at + ivec2(2, 0), 0), vec4(0.0, 0.0, 0.0, 1.0)));
      }`,
};
export function crowdMaterial(kind, seats, uniforms) {
  return build({
    kind, textured: false, crowd: true, defines: { SEATS: seats, ...(kind === 'body' ? { USE_SKINNING: '' } : {}) },
    uniforms, side: kind === 'cloth' ? THREE.DoubleSide : THREE.FrontSide, vertexColors: true,
  });
}

function materialFor(mesh, source, flat) {
  const attr = mesh.geometry.attributes;
  const kind = source.userData.kind?.replace(/^sign_.*/, 'sign') ?? (attr.aSurf ? 'body' : attr.aCloth ? 'cloth' : attr.aBend ? 'grass'
    : mesh.name === 'whale' ? 'whale' : source.map ? 'leaf' : attr.color ? 'painted' : 'plain');
  const worn = ['body', 'cloth'].includes(kind) && source.userData.uniforms;
  const key = [source.userData.kind ?? kind, worn && source.id, flat, mesh.isInstancedMesh, source.side, source.map?.id].join('/');
  if (materials.has(key)) return materials.get(key);
  if (MAKERS.has(kind)) return materials.set(key, MAKERS.get(kind)(flat)).get(key);
  const textured = !flat && TEXTURED.has(kind);
  const material = build({
    kind, textured, side: source.side,
    uniforms: { map: { value: source.map }, tDetail: { value: textured ? lightTexture() : null }, ...source.userData.own, ...worn },
    vertexColors: !!attr.color && ['painted', 'body', 'cloth', 'leaf'].includes(kind),
  });
  materials.set(key, material);
  return material;
}

function build({ kind, textured, crowd = false, uniforms, ...options }) {
  const body = kind === 'body';
  const woven = kind === 'cloth' && !crowd;   // rivals are too far off for a pattern
  const bright = BRIGHT.has(kind);
  const snow = ['grass', 'terrain', 'rock', 'leaf', 'marble'].includes(kind);
  const along = ALONG[kind], turf = kind === 'terrain';
  const white = (c, n) => `${c} = mix(${c},vec3(0.82,0.9,1.0),uSnow*smoothstep(0.38,0.83,${n}));`;
  return new THREE.ShaderMaterial({
    ...options,
    uniforms: { ...ATMOS, ...surfaceUniforms, ...uniforms },
    vertexShader: /* glsl */ `
      #include <common>
      ${crowd ? CROWD.pars + (body ? CROWD.body + CROWD.bones : '') : `#include <skinning_pars_vertex>\n${body ? `${WORN_GLSL}\nuniform vec3 uFx[2];\n#define FX(i) uFx[i]` : kind === 'cloth' ? 'uniform vec4 uTeam;' : ''}`}
      ${body ? `attribute vec4 aSurf, aFab;\n${PLAIN_FABRIC_GLSL}` : ''}
      uniform vec3 uGrassA,uGrassB,uRockA,uRockB,uLeafA,uLeafB,uMarble,uMarbleDark,uGlowCol;
      uniform vec3 uSunCol,uRange,uFogParams,uFillSky,uFillGround;
      uniform float uSnow;
      ${LIGHT_AIR_GLSL}
      varying vec3 vLit;
      varying vec4 vAir;
      varying vec2 vTex;
      ${turf ? 'varying vec4 vTurf;' : ''}
      ${kind === 'sign' ? LIVE_GLSL : ''}
      ${body ? DRESS_GLSL : kind === 'cloth' ? ACCENT_GLSL : ''}
      ${woven ? 'attribute vec2 aCloth; varying vec2 vCloth; varying vec3 vShine;' : ''}
      void main() {
        ${crowd ? 'uTeam = vec4(uTeams[int(aWho)].rgb, 1.0); uWash = uTeams[int(aWho)].a;' : ''}
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        ${crowd && body ? 'if (aCrest > 0.5 && aCrest != uCrests[int(aWho)]) transformed = vec3(0.0);' : ''}
        #include <skinning_vertex>
        vec4 p = vec4(transformed,1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          objectNormal = mat3(instanceMatrix) * objectNormal;
        #endif
        p = modelMatrix * p;
        ${crowd ? 'p.xyz = p.xyz * uAt[int(aWho)].w + uAt[int(aWho)].xyz;' : ''}
        vec3 n = normalize(mat3(modelMatrix) * objectNormal);
        float t = 0.48 + 0.29 * sin(dot(p.xyz,vec3(0.21,0.38,0.07))) + 0.18 * n.x;
        vec3 c = ${colour[kind]};
        ${snow ? white('c', 'n.y') : ''}
        float sun = max(0.0, dot(n,uSunDir));
        vec3 light = mix(uFillGround,uFillSky,n.y*0.5+0.5)${along ? ' * mix(0.62,1.0,smoothstep(-0.95,0.15,n.y))' : ''} + sun*uSunCol*0.31 + uClock.y;
        ${body ? 'light += vec3(0.25 + shine); vec3 own = plainly(c, aFab, position, aSurf.z, uClock.x, FX(0), FX(1));' : kind === 'cloth' ? 'light += vec3(0.25);' : ''}
        ${woven ? 'vCloth = aCloth; vShine = light;' : ''}
        vec3 ray = p.xyz - cameraPosition;
        float d = length(ray);
        float haze = mix(min(0.75,d*uFogParams.x*0.78),1.0,smoothstep(uRange.x,uRange.y,d));
        ${along ? 'haze = max(haze, 0.62*smoothstep(uFogParams.z + 24.0, uFogParams.z + 6.0, p.y));' : ''}
        vAir = vec4(lightAir(ray / d) * haze, 1.0 - haze);
        vLit = ${bright ? 'c' : body ? 'c * light * (0.35 + 0.65 * aSurf.w) + own' : 'c * light'};
        ${turf ? `vec3 top = mix(uGrassA,uGrassB,t); ${white('top', 'n.y')} vTurf = vec4(top * light, smoothstep(0.34,0.94,n.y));` : ''}
        vTex = ${textured ? `vec2(p.x + p.z*0.64, p.y + p.z*0.38 - p.x*0.23)*vec2(${(along ?? [0.026, 0.026]).map((k) => k.toFixed(4))})` : 'uv'};
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLit;
      varying vec4 vAir;
      varying vec2 vTex;
      ${turf ? 'varying vec4 vTurf;' : ''}
      uniform sampler2D map, tDetail;
      ${kind === 'sign' ? 'uniform sampler2D tPools, tPlan; uniform vec4 uChase;' : ''}
      ${woven ? `varying vec2 vCloth; varying vec3 vShine; uniform vec4 uTeam;${WEAVES}` : ''}
      void main() {
        ${kind === 'leaf' ? 'if (texture2D(map,vTex).a < 0.38) discard;' : ''}
        vec3 c = vLit;
        ${woven ? 'vec2 fire; c = patterned(c, vCloth, vShine, fire);' : ''}
        ${textured ? `vec4 g = texture2D(tDetail,vTex); c *= ${GRAIN[kind === 'basalt' ? 'basalt' : along ? 'rock' : 'other']};` : ''}
        ${turf ? `c = mix(c, vTurf.rgb${textured ? ' * (0.60 + 0.55*g.r + 0.30*g.b)' : ''}, smoothstep(0.40,0.60,vTurf.a${textured ? ' + (g.b - 0.5)*0.5' : ''}));` : ''}
        ${kind === 'sign' ? `float lit = dot(texture2D(tPools,vTex),uChase);
        c *= mix(0.10,1.0,smoothstep(0.44,0.56,texture2D(tPlan,vTex).b)) * (0.62 + 1.5*lit);` : ''}
        // The air comes last, so far things lose their texture along with their colour.
        gl_FragColor = vec4(c*vAir.a + vAir.rgb,1.0);
      }`,
  });
}

export function setLightMaterial(mesh, quality) {
  const source = originals.get(mesh) ?? mesh.material;
  if (!source || !(source.isMeshStandardMaterial || source.isMeshLambertMaterial) || source.transparent) return;
  if (quality.light) {
    originals.set(mesh, source);
    mesh.material = materialFor(mesh, source, quality.flat);
  } else if (originals.has(mesh)) {
    mesh.material = source;
    originals.delete(mesh);
  }
}


export function createSea(flat) {
  const geometry = new THREE.PlaneGeometry(2400, 2400, flat ? 1 : 72, flat ? 1 : 72).rotateX(-Math.PI / 2);
  const uniforms = {
    ...ATMOS, tNoise: { value: lightTexture() },
    uLit: { value: new THREE.Vector3() }, uShade: { value: new THREE.Vector3() }, uLift: { value: 0 },
  };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vP; uniform float uLift;
      ${flat ? '' : `uniform sampler2D tNoise;
      varying vec4 vAir;
      varying float vBulk;
      ${LIGHT_AIR_GLSL}
      float bank(vec2 at) { return texture2D(tNoise,at*0.0015 + uClock.x*0.00012).r; }`}
      void main() {
        vec3 p = position + vec3(cameraPosition.x,uLift - 36.0,cameraPosition.z);
        ${flat ? '' : `float high = bank(p.xz);
        p.y += (high - 0.5) * 29.0;
        // Lit where the bank falls away toward the sun, dark behind it.
        vBulk = high*0.7 + (high - bank(p.xz + uSunDir.xz*70.0))*1.5;
        vec3 ray = p - cameraPosition;
        float d = length(ray), haze = smoothstep(90.0,760.0,d);
        vAir = vec4(lightAir(vec3(ray.x,0.0,ray.z)/d) * haze, 1.0 - haze);`}
        vP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tNoise;
      varying vec3 vP;
      uniform vec3 uHorizon,uShade,uLit,uClock;
      ${flat ? '' : 'varying vec4 vAir; varying float vBulk;'}
      void main() {
        ${flat ? `vec2 p = vP.xz * 0.00165 + uClock.x * 0.00048;
        vec4 cloud = texture2D(tNoise,p);
        float sun = cloud.r + (cloud.b - 0.5)*0.16;
        vec3 color = mix(uShade,uLit,smoothstep(0.25,0.70,sun));
        float fog = smoothstep(110.0,650.0,distance(cameraPosition,vP));
        gl_FragColor = vec4(mix(color,uHorizon,fog),1.0);` : `
        vec4 puff = texture2D(tNoise,vP.xz*0.0052 + uClock.x*0.0009);
        float sun = vBulk + (puff.r - 0.5)*0.75 + (puff.b - 0.5)*0.22;
        vec3 color = mix(uShade,uLit,smoothstep(-0.05,0.95,sun));
        gl_FragColor = vec4(color*vAir.a + vAir.rgb,1.0);`}
      }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export function createBlob() {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 q; void main(){q=uv*2.0-1.0;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: 'varying vec2 q; void main(){gl_FragColor=vec4(0.04,0.016,0.08,0.52*max(0.0,1.0-dot(q,q)));}',
    transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.visible = false;
  return mesh;
}

