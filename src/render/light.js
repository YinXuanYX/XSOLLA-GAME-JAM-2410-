import * as THREE from 'three';
import { TEAM_GLSL } from '../actors/materials.js';
import { ATMOS } from './atmosphere.js';
import { LIVE_GLSL, surfaceUniforms } from './surfaces.js';
import { detailTexture } from './textures.js';

// Vertex lighting keeps the same palette while endless blends between biomes.
const colour = {
  terrain: 'mix(mix(uRockA,uRockB,t), mix(uGrassA,uGrassB,t), smoothstep(0.54,0.8,n.y))',
  rock: 'mix(uRockA,uRockB,t)',
  basalt: 'mix(uRockA,uRockB,t)',
  basaltRock: 'mix(uRockA,uRockB,t)',
  cave: 'mix(uRockA,uRockB,t) * 0.9 + vec3(0.02,0.06,0.12)',
  marble: 'mix(uMarbleDark,uMarble,t)',
  statue: 'mix(uMarbleDark,uMarble,t)',
  copper: 'mix(vec3(0.75,0.34,0.12),vec3(0.13,0.35,0.36),t)',
  gold: 'vec3(1.0,0.58,0.17)',
  glow: 'uGlowCol * 3.2',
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
  body: 'teamed(color.rgb)',
  cloth: 'teamed(color.rgb)',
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

// Rivals are drawn in one go: `aWho` picks each one's place, colour and row of bones.
const CROWD = {
  pars: /* glsl */ `
      attribute float aWho;
      uniform vec4 uAt[SEATS], uTeams[SEATS];
      vec4 uTeam;
      ${TEAM_GLSL.replace(/uniform vec4 uTeam;.*/, '')}`,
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
  const team = ['body', 'cloth'].includes(kind) && source.userData.uniforms?.uTeam;
  const key = [source.userData.kind ?? kind, team && source.id, flat, mesh.isInstancedMesh, source.side, source.map?.id].join('/');
  if (materials.has(key)) return materials.get(key);
  if (MAKERS.has(kind)) return materials.set(key, MAKERS.get(kind)(flat)).get(key);
  const textured = !flat && TEXTURED.has(kind);
  const material = build({
    kind, textured, team, side: source.side,
    uniforms: { map: { value: source.map }, tDetail: { value: textured ? lightTexture() : null }, ...source.userData.own, ...(team ? { uTeam: team } : {}) },
    vertexColors: !!attr.color && ['painted', 'body', 'cloth', 'leaf'].includes(kind),
  });
  materials.set(key, material);
  return material;
}

function build({ kind, textured, team = false, crowd = false, uniforms, ...options }) {
  const bright = BRIGHT.has(kind);
  const snow = ['grass', 'terrain', 'rock', 'leaf', 'marble'].includes(kind);
  return new THREE.ShaderMaterial({
    ...options,
    uniforms: { ...ATMOS, ...surfaceUniforms, ...uniforms },
    vertexShader: /* glsl */ `
      #include <common>
      ${crowd ? CROWD.pars + (kind === 'body' ? CROWD.bones : '') : '#include <skinning_pars_vertex>'}
      uniform vec3 uGrassA,uGrassB,uRockA,uRockB,uLeafA,uLeafB,uMarble,uMarbleDark,uGlowCol;
      uniform vec3 uHorizon,uSunDir,uSunCol,uClock,uRange,uFogParams;
      uniform float uSnow;
      varying vec3 vLit;
      varying vec2 vTex;
      ${kind === 'sign' ? LIVE_GLSL + 'varying float vHaze;' : ''}
      ${team ? TEAM_GLSL : ''}
      void main() {
        ${crowd ? 'uTeam = uTeams[int(aWho)];' : ''}
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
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
        vec3 c = ${team || crowd ? colour[kind] : colour[kind].replace(/teamed\((.*)\)/, '$1')};
        ${snow ? 'c = mix(c,vec3(0.82,0.9,1.0),uSnow*smoothstep(0.38,0.83,n.y));' : ''}
        float sun = max(0.0, dot(n,uSunDir));
        vec3 light = mix(vec3(0.24,0.18,0.19),vec3(0.44,0.52,0.67),n.y*0.5+0.5) + sun*uSunCol*0.31 + uClock.y;
        ${kind === 'body' || kind === 'cloth' ? 'light += vec3(0.25);' : ''}
        float d = distance(cameraPosition,p.xyz);
        float haze = mix(min(0.75,d*uFogParams.x*0.78),1.0,smoothstep(uRange.x,uRange.y,d));
        ${kind === 'sign' ? 'vHaze = haze; vLit = c;' : `vLit = mix(${bright ? 'c' : 'c * light'},uHorizon,haze);`}
        vTex = ${textured ? 'vec2(p.x + p.z*0.64, p.y + p.z*0.38 - p.x*0.23)*0.026' : 'uv'};
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vLit;
      varying vec2 vTex;
      uniform sampler2D map, tDetail;
      ${kind === 'sign' ? 'uniform sampler2D tPools, tPlan; uniform vec4 uChase; uniform vec3 uHorizon; varying float vHaze;' : ''}
      void main() {
        ${kind === 'leaf' ? 'if (texture2D(map,vTex).a < 0.38) discard;' : ''}
        vec3 c = vLit;
        ${textured ? 'vec4 grain = texture2D(tDetail,vTex); c *= 0.54 + 0.6*grain.r + 0.19*grain.b + 0.14*grain.g;' : ''}
        ${kind === 'sign' ? `float lit = dot(texture2D(tPools,vTex),uChase);
        c *= mix(0.10,1.0,smoothstep(0.44,0.56,texture2D(tPlan,vTex).b)) * (0.62 + 1.5*lit);
        c = mix(c,uHorizon,vHaze);` : ''}
        gl_FragColor = vec4(c,1.0);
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
    uLit: { value: new THREE.Vector3() }, uShade: { value: new THREE.Vector3() },
  };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec3 vP;
      uniform sampler2D tNoise;
      void main() {
        vec3 p = position + vec3(cameraPosition.x,-36.0,cameraPosition.z);
        ${flat ? '' : 'p.y += (texture2D(tNoise,p.xz*0.0015).r - 0.5) * 29.0;'}
        vP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p,1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tNoise;
      varying vec3 vP;
      uniform vec3 uHorizon,uShade,uLit,uClock;
      void main() {
        vec2 p = vP.xz * 0.00165 + uClock.x * 0.00048;
        vec4 cloud = texture2D(tNoise,p);
        float sun = cloud.r + (cloud.b - 0.5)*0.16;
        vec3 color = mix(uShade,uLit,smoothstep(0.25,0.70,sun));
        float fog = smoothstep(110.0,650.0,distance(cameraPosition,vP));
        gl_FragColor = vec4(mix(color,uHorizon,fog),1.0);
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

