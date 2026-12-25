import * as THREE from 'three';
import { ATMOS, LIGHT_AIR_GLSL, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { rng } from '../../../core/noise.js';
import { MOUTH, EXIT } from './cavern.js';

const _vp = new THREE.Matrix4(), _frustum = new THREE.Frustum(), _sphere = new THREE.Sphere();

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

const STONE_LIGHT_VERT = /* glsl */ `
  ${LIGHT_AIR_GLSL}
  uniform vec3 uFogParams, uRange;
  attribute vec3 aMineral;
  varying vec3 vNeon, vMineral, vAir, vRock, vFace;
  varying float vPlane, vEdge, vTide, vKeep;
  void main() {
    vec3 p = position, n = normalize(normal), ray = p - cameraPosition;
    float dist = length(ray);
    vEdge = pow(1.0 - abs(clamp(dot(n, ray / max(dist, 0.001)), -1.0, 1.0)), 3.0);
    vTide = sin(p.z * 0.035 + uClock.x * 1.8 + p.y * 0.066);
    float hue = smoothstep(-0.65, 0.65, sin(p.z * 0.017 + p.y * 0.048) + p.x * 0.004);
    vec3 neon = mix(vec3(0.018,0.69,1.0), vec3(0.55,0.095,1.0), hue);
    vNeon = mix(neon, vec3(0.07,1.0,0.68), smoothstep(2180.0,2360.0,-p.z));
    vPlane = aMineral.x > 0.5 ? dot(n, vec3(-0.54,0.68,0.49)) * 0.46 + 0.56 : 0.6 + 0.4 * dot(n, vec3(0.34,0.77,0.53));
    vRock = aMineral.x > 0.5 ? vec3((p.x + p.z) * 0.06, aMineral.y * 0.62, 0.0) : p / 57.0;
    vFace = abs(n);
    float k = uFogParams.y, a = exp(-max(cameraPosition.y - uFogParams.z, -20.0) * k), t = ray.y * k;
    float airK = clamp(a * (abs(t) > 0.001 ? (1.0 - exp(-t)) / t : 1.0), 0.05, 6.0);
    float f = 1.0 - (1.0 - smoothstep(uRange.x, uRange.y, dist)) * exp(-uFogParams.x * dist * airK * smoothstep(0.0, 90.0, dist));
    vec3 d = ray / max(dist, 0.001);
    d.y = abs(d.y) * 0.45;
    vAir = lightAir(normalize(d)) * f;
    vKeep = 1.0 - f;
    vMineral = aMineral;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }
`;

const STONE_LIGHT_FRAG = /* glsl */ `
  uniform sampler2D tRock;
  varying vec3 vNeon, vMineral, vAir, vRock, vFace;
  varying float vPlane, vEdge, vTide, vKeep;
  void main() {
    vec3 colour, q = vRock, qx = dFdx(q), qy = dFdy(q);
    if (vMineral.x > 0.5) {
      float h = vMineral.y;
      #ifdef FLAT
        float band = 0.5;
      #else
        float band = textureGrad(tRock, q.xy, qx.xy, qy.xy).a;
      #endif
      float glow = h * h * (1.0 + 1.25 * vPlane + vTide * 0.45);
      colour = vNeon * (glow + 0.36 * vEdge + 0.17 * vPlane) * (0.65 + 0.7 * band);
      colour += vec3(0.5,0.9,1.0) * (vEdge * 0.56 + smoothstep(0.76,1.0,h));
    } else {
      // Only from the side the wall faces most, where the full shader blends all three.
      vec4 rock = vFace.x > max(vFace.y, vFace.z) ? textureGrad(tRock, q.zy, qx.zy, qy.zy) : vFace.y > vFace.z ? textureGrad(tRock, q.xz, qx.xz, qy.xz) : textureGrad(tRock, q.xy, qx.xy, qy.xy);
      float layer = rock.r * 0.78 + rock.a * 0.34 + 0.16 * vMineral.y + rock.b * 0.12;
      float vein = (1.0 - smoothstep(0.0,0.11,rock.g)) * smoothstep(0.68,0.93,layer);
      float colony = smoothstep(0.77,0.95,layer);
      colour = vec3(0.019,0.042,0.097) * (vPlane + vEdge) * (0.22 + rock.g + rock.b * 0.75);
      colour += vNeon * vPlane * (0.48 * vMineral.z + 0.2 * colony) * (rock.g + 0.23);
      colour += vNeon * (vein + colony * 0.18 * smoothstep(0.56,0.80,rock.r)) * (1.35 + vTide * 0.7);
    }
    gl_FragColor = vec4(colour * vKeep + vAir, 1.0);
  }
`;

function jellyGeo(colonies, light = false) {
  const random = rng(252), points = [], index = [], lightAttr = [];
  const point = (x, y, z, value) => { points.push(x, y, z); lightAttr.push(value); };
  const join = (i, width) => {
    const j = i - width;
    index.push(i, j, j + 1, i, j + 1, i + 1);
  };
  const layers = light ? 5 : 7, segs = light ? 16 : 40;
  for (let layer = 0; layer <= layers; layer++) {
    const t = layer / layers, r = Math.sin(t * 1.86);
    for (let i = 0; i <= segs; i++) {
      const a = Math.PI * 2 * i / segs, rib = Math.cos(a * 10);
      if (layer && i < segs) join(lightAttr.length, segs + 1);
      point(r * Math.cos(a), Math.cos(t * 1.86) * 0.86 + t * t * rib * 0.075, r * Math.sin(a),
        layer === layers ? 2.5 : 0.12 + 0.32 * t + 0.35 * Math.max(0, rib));
    }
  }
  const arms = light ? 8 : 12, steps = light ? 6 : 14;
  for (let k = 0; k < arms; k++) {
    const a = k * Math.PI * 2 / arms, len = random.range(1.8, 4.6), r = random.range(0.28, 0.8);
    for (let i = 0; i <= steps; i++) {
      if (i) join(lightAttr.length, 2);
      const t = i / steps, turn = a + t * 2.6;
      for (const side of [-1, 1]) {
        const w = r + side * (0.057 - 0.046 * t);
        point(Math.cos(turn) * w, -0.1 - t * len, Math.sin(turn) * w, 1.1 - 0.73 * t);
      }
    }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(index);
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(lightAttr, 1));
  const attr = new THREE.InstancedBufferAttribute(new Float32Array(colonies), 4);
  if (light) attr.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aColony', attr);
  g.instanceCount = colonies.length / 4;
  return g;
}

// A colony of comb jellies in one draw. The bells contract before the
// tentacles follow, with a phase lag along each filament.
function jellies(track) {
  const random = rng(252), colonies = [];
  for (let k = 0; k < 12; k++) { random.range(1.8, 4.6); random.range(0.28, 0.8); }
  for (let s = MOUTH + 90; s < EXIT - 60; s += random.range(90, 165)) {
    const side = random.sign(), height = random.range(-8, 25);
    for (let j = 0; j < 6; j++) {
      const p = track.place(s + random.range(-22, 22), side * random.range(29, 36), height + random.range(-8, 8));
      colonies.push(p.x, p.y, p.z, j ? random.range(0.48, 1.72) : 3.5);
    }
  }
  const fullGeo = jellyGeo(colonies, false);
  const fullMat = new THREE.ShaderMaterial({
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
  });
  const mesh = new THREE.Mesh(fullGeo, fullMat);
  mesh.frustumCulled = false;
  mesh.userData = { colonies: new Float32Array(colonies), fullGeo, fullMat, liteGeo: null, liteMat: null };
  return mesh;
}

export class Caves {
  constructor(level) {
    this.root = new THREE.Group();
    this.uniforms = { ...ATMOS, tRock: { value: detailTexture() } };
    this.rock = new THREE.ShaderMaterial({
      uniforms: this.uniforms, side: THREE.DoubleSide,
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
    this.sections = [];
    for (const { prefab } of level.placements) {
      if (prefab.cavern) {
        const mesh = new THREE.Mesh(prefab.geometry, this.rock);
        this.sections.push(mesh);
        this.root.add(mesh);
      }
    }
    this.jellies = jellies(level.track);
    this.root.add(this.jellies);
    this.light = false;
    this.flat = false;
    this.reach = 460;
  }

  setQuality(q) {
    const light = Boolean(q.light), flat = Boolean(q.flat);
    this.reach = light ? Math.min(460, q.distance + 20) : 460;
    if (light === this.light && flat === this.flat) return;
    this.light = light;
    this.flat = flat;
    let mat = this.rock;
    if (light) {
      this.liteRocks ??= {};
      const key = flat ? 'flat' : 'low';
      mat = this.liteRocks[key] ??= new THREE.ShaderMaterial({
        uniforms: this.uniforms, side: THREE.DoubleSide,
        vertexShader: STONE_LIGHT_VERT, fragmentShader: STONE_LIGHT_FRAG,
        defines: flat ? { FLAT: 1 } : {},
      });
    }
    for (const mesh of this.sections) mesh.material = mat;
    const j = this.jellies.userData;
    if (light) {
      j.liteGeo ??= jellyGeo(j.colonies, true);
      j.liteMat ??= new THREE.ShaderMaterial({
        uniforms: { ...ATMOS }, side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          ${LIGHT_AIR_GLSL}
          uniform vec3 uFogParams, uRange;
          attribute vec4 aColony;
          attribute float aLight;
          varying vec3 vColour;
          void main() {
            vec3 p = position;
            float tail = max(0.0,-p.y-0.32);
            float pulse = uClock.x*2.1 + aColony.z + tail * 1.3;
            p.xz *= 0.91 + 0.12*cos(pulse);
            p.xz += vec2(sin(pulse),cos(pulse))*tail*0.13;
            p.y += sin(pulse)*0.14;
            vec3 wp = aColony.xyz + p*aColony.w;
            wp.y += sin(aColony.x + uClock.x*0.47)*2.7;
            vec3 col = mix(vec3(0.18,0.83,1.0),vec3(1.0,0.2,0.52),0.5+0.5*sin(aColony.z));
            col *= aLight*(1.0 + 0.42*cos(pulse));
            vec3 ray = wp - cameraPosition; float dist = length(ray);
            float k = uFogParams.y, a = exp(-max(cameraPosition.y - uFogParams.z, -20.0) * k), t = ray.y * k;
            float airK = clamp(a * (abs(t) > 0.001 ? (1.0 - exp(-t)) / t : 1.0), 0.05, 6.0);
            float f = 1.0 - (1.0 - smoothstep(uRange.x, uRange.y, dist)) * exp(-uFogParams.x * dist * airK * smoothstep(0.0, 90.0, dist));
            vec3 d = ray / max(dist, 0.001); d.y = abs(d.y) * 0.45;
            vColour = mix(col, lightAir(normalize(d)), f);
            gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          }`,
        fragmentShader: 'varying vec3 vColour; void main() { gl_FragColor = vec4(vColour, 1.0); }',
      });
      this.jellies.geometry = j.liteGeo;
      this.jellies.material = j.liteMat;
    } else {
      this.jellies.geometry = j.fullGeo;
      this.jellies.material = j.fullMat;
    }
  }

  update(eye, _time, camera = null) {
    this.jellies.visible = eye.z < -1210 && eye.z > -2530;
    if (this.jellies.visible && this.light) {
      const { colonies, liteGeo } = this.jellies.userData;
      const attr = liteGeo.attributes.aColony, arr = attr.array, max2 = this.reach * this.reach;
      const hasFrustum = Boolean(camera);
      if (hasFrustum) {
        camera.updateMatrixWorld();
        _frustum.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      }
      let n = 0;
      for (let i = 0; i < colonies.length; i += 4) {
        const x = colonies[i], y = colonies[i + 1], z = colonies[i + 2], s = colonies[i + 3];
        const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
        if (dx * dx + dy * dy + dz * dz > max2) continue;
        if (hasFrustum) {
          _sphere.center.set(x, y, z);
          _sphere.radius = s * 5 + 6;
          if (!_frustum.intersectsSphere(_sphere)) continue;
        }
        arr[n * 4] = x; arr[n * 4 + 1] = y; arr[n * 4 + 2] = z; arr[n * 4 + 3] = s;
        n++;
      }
      liteGeo.instanceCount = n;
      this.jellies.visible = n > 0;
      if (n) attr.needsUpdate = true;
    }
    for (const mesh of this.sections) {
      mesh.visible = mesh.geometry.boundingSphere.distanceToPoint(eye) < this.reach;
    }
  }

  dispose() {
    this.rock.dispose();
    for (const m of Object.values(this.liteRocks ?? {})) m.dispose();
    const j = this.jellies.userData;
    j.fullGeo.dispose(); j.fullMat.dispose();
    j.liteGeo?.dispose(); j.liteMat?.dispose();
  }
}
