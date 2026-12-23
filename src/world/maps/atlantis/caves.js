import * as THREE from 'three';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../../core/noise.js';
import { MOUTH, EXIT } from './cavern.js';

// The seam of phosphorescent plankton travels up the walls in the direction
// of the current. Near the chimney it changes from violet to sunlit mint.
const STONE = /* glsl */ `
  ${SKY_GLSL}
  uniform sampler2D tRock;
  varying vec3 vPosition, vNormalRock, vMineral;
  void main() {
    vec3 p = vPosition, ray = p - cameraPosition;
    vec3 face = normalize(cross(dFdx(p), dFdy(p)));
    vec3 n = normalize(mix(face, vNormalRock, 0.58 * (1.0 - vMineral.x)));
    float edge = pow(1.0 - abs(clamp(dot(n, normalize(ray)), -1.0, 1.0)), 3.0);
    float tide = sin(p.z * 0.035 + uClock.x * 1.8 + p.y * 0.066);
    float hue = smoothstep(-0.65, 0.65, sin(p.z * 0.017 + p.y * 0.048) + p.x * 0.004);
    vec3 neon = mix(vec3(0.018,0.69,1.0), vec3(0.55,0.095,1.0), hue);
    neon = mix(neon, vec3(0.07,1.0,0.68), smoothstep(2180.0,2360.0,-p.z));
    vec3 colour;
    if (vMineral.x > 0.5) {
      float h = vMineral.y;
      float facet = dot(n, vec3(-0.54,0.68,0.49)) * 0.46 + 0.56;
      float band = texture2D(tRock, vec2((p.x+p.z)*0.06, h*0.62)).a;
      float glow = h * h * (1.0 + 1.25 * facet + tide * 0.45);
      colour = neon * (glow + 0.36 * edge + 0.17 * facet) * (0.65 + 0.7 * band);
      colour += vec3(0.5,0.9,1.0) * (edge * 0.56 + smoothstep(0.76,1.0,h));
    } else {
      vec3 w = n * n;
      vec3 q = p / 57.0;
      vec4 rock = texture2D(tRock, q.zy) * w.x + texture2D(tRock, q.xz) * w.y + texture2D(tRock, q.xy) * w.z;
      vec4 grains = texture2D(tRock, vec2(p.x+p.z, p.y+p.x*0.24)*0.094);
      float plane = 0.6 + 0.4 * dot(n, vec3(0.34,0.77,0.53));
      float layer = rock.r * 0.82 + rock.a * 0.36 + 0.16 * vMineral.y + grains.b * 0.17;
      float vein = (1.0 - smoothstep(0.0,0.115,rock.g)) * smoothstep(0.68,0.93,layer);
      float colony = smoothstep(0.77,0.95,layer);
      float spores = (1.0 - smoothstep(0.04,0.18,grains.g)) * smoothstep(0.56,0.77,grains.r);
      colour = vec3(0.019,0.042,0.097) * (plane + edge) * (0.17 + rock.g + grains.b);
      colour += neon * plane * (0.48 * vMineral.z + 0.2 * colony) * (rock.g + 0.23);
      colour += neon * (vein + colony * 3.8 * spores) * (1.35 + tide * 0.7);
    }
    gl_FragColor = vec4(applyAir(colour, cameraPosition, ray),1.0);
  }
`;

// A colony of comb jellies in one draw. The bells contract before the
// tentacles follow, with a phase lag along each filament.
function jellies(track) {
  const random = rng(252), points = [], index = [], light = [], colonies = [];
  const point = (x, y, z, value) => { points.push(x, y, z); light.push(value); };
  const join = (i, width) => {
    const j = i - width;
    index.push(i, j, j + 1, i, j + 1, i + 1);
  };
  for (let layer = 0; layer <= 7; layer++) {
    const t = layer / 7, r = Math.sin(t * 1.86);
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * i / 20, rib = Math.cos(a * 10);
      if (layer && i < 40) join(light.length, 41);
      point(r * Math.cos(a), Math.cos(t * 1.86) * 0.86 + t * t * rib * 0.075, r * Math.sin(a),
        layer === 7 ? 2.5 : 0.12 + 0.32 * t + 0.35 * Math.max(0, rib));
    }
  }
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6, len = random.range(1.8, 4.6), r = random.range(0.28, 0.8);
    for (let i = 0; i <= 14; i++) {
      if (i) join(light.length, 2);
      const t = i / 14, turn = a + t * 2.6;
      for (const side of [-1, 1]) {
        const w = r + side * (0.057 - 0.046 * t);
        point(Math.cos(turn) * w, -0.1 - t * len, Math.sin(turn) * w, 1.1 - 0.73 * t);
      }
    }
  }
  for (let s = MOUTH + 90; s < EXIT - 60; s += random.range(90, 165)) {
    const side = random.sign(), height = random.range(-8, 25);
    for (let j = 0; j < 6; j++) {
      const p = track.place(s + random.range(-22, 22), side * random.range(29, 36), height + random.range(-8, 8));
      colonies.push(p.x, p.y, p.z, j ? random.range(0.48, 1.72) : 3.5);
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 1));
  g.setAttribute('aColony', new THREE.InstancedBufferAttribute(new Float32Array(colonies), 4));
  g.instanceCount = colonies.length / 4;
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    uniforms: { ...ATMOS }, side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform vec3 uClock;
      attribute vec4 aColony;
      attribute float aLight;
      varying vec3 vP, vColour;
      void main() {
        vec3 p = position;
        float tail = max(0.0,-p.y-0.32);
        float pulse = uClock.x*2.1 + aColony.z + tail * 1.3;
        p.xz *= 0.91 + 0.12*cos(pulse);
        p.xz += vec2(sin(pulse),cos(pulse))*tail*0.13;
        p.y += sin(pulse)*0.14;
        vP = aColony.xyz + p*aColony.w;
        vP.y += sin(aColony.x + uClock.x*0.47)*2.7;
        vColour = mix(vec3(0.18,0.83,1.0),vec3(1.0,0.2,0.52),0.5+0.5*sin(aColony.z));
        vColour *= aLight*(1.0 + 0.42*cos(pulse));
        gl_Position = projectionMatrix * viewMatrix * vec4(vP,1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${SKY_GLSL}
      varying vec3 vP, vColour;
      void main() { gl_FragColor = vec4(applyAir(vColour,cameraPosition,vP-cameraPosition),1.0); }`,
  }));
  mesh.frustumCulled = false;
  return mesh;
}

export class Caves {
  constructor(level) {
    this.root = new THREE.Group();
    this.rock = new THREE.ShaderMaterial({
      uniforms: { ...ATMOS, tRock: { value: detailTexture() } }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec3 aMineral;
        varying vec3 vPosition, vNormalRock, vMineral;
        void main() {
          vPosition = position;
          vNormalRock = normal;
          vMineral = aMineral;
          gl_Position = projectionMatrix * viewMatrix * vec4(position,1.0);
        }`,
      fragmentShader: STONE,
    });
    for (const { prefab } of level.placements) {
      if (prefab.cavern) this.root.add(new THREE.Mesh(prefab.geometry, this.rock));
    }
    this.jellies = jellies(level.track);
    this.root.add(this.jellies);
  }

  update(eye) {
    this.jellies.visible = eye.z < -1210 && eye.z > -2530;
    for (const mesh of this.root.children) {
      if (mesh !== this.jellies) mesh.visible = mesh.geometry.boundingSphere.distanceToPoint(eye) < 460;
    }
  }

  dispose() {
    this.rock.dispose();
    this.jellies.geometry.dispose();
    this.jellies.material.dispose();
  }
}
