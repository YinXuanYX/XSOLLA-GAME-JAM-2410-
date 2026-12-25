import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { solveLimb } from '../../../actors/limbs.js';
import { ATMOS, LIGHT_AIR_GLSL, SKY_GLSL } from '../../../render/atmosphere.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const HIPS = 0, CHEST = 1, HELM = 2, SPEAR = 3, ARM = 4, LEG = 10, JOINTS = 16;
const MAIL = 0, GILT = 1, ENAMEL = 2, LIGHT = 3, SILK = 4;
const TIP = 18;

// The pieces of armour are rigid. Each vertex needs only a joint number and
// a finish, so a whole warrior (including the weapon) fits in one draw.
function armour(cold, light = false) {
  const parts = [];
  function add(joint, metal, g) {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const n = g.attributes.position.count;
    g.setAttribute('joint', new T.BufferAttribute(new Uint8Array(n).fill(joint), 1));
    g.setAttribute('finish', new T.BufferAttribute(new Uint8Array(n).fill(metal), 1));
    parts.push(g);
  }
  const shell = (x, y, z, a, b, c, roll = 0) => new T.SphereGeometry(1, light ? 7 : 12, light ? 5 : 8)
    .scale(a, b, c).rotateZ(roll).translate(x, y, z);
  const rim = (r, y, t = .14) => new T.TorusGeometry(r, t, light ? 4 : 6, light ? 10 : 22).rotateX(Math.PI / 2).translate(0, y, 0);
  const plate = (r, base, y, height) => new T.CylinderGeometry(r, base, height, light ? 8 : 14).translate(0, y, 0);
  const jewel = (x, y, z, a, b, c, roll = 0) => new T.OctahedronGeometry().scale(a, b, c).rotateZ(roll).translate(x, y, z);

  add(HIPS, MAIL, shell(0, 0, 0, 2.3, 2.45, 3.6));
  add(HIPS, GILT, plate(3.25, 3.85, .35, 1.15).scale(.72, 1, 1));
  add(HIPS, LIGHT, rim(3.56, .35).scale(.73, 1, 1));
  add(CHEST, MAIL, plate(4.65, 3, 4.9, 8.8).scale(.68, 1, 1));
  for (let i = 0; i < 3; i++) {
    const y = 1.85 + i * 1.35, r = 3.4 + i * .31;
    add(CHEST, ENAMEL, plate(r, r - .3, y, 1.5).scale(.76, 1, 1));
    add(CHEST, GILT, rim(r, y + .7).scale(.76, 1, 1));
  }
  add(CHEST, ENAMEL, shell(.06, 7.8, 0, 3.35, 3.45, 5.12));
  add(CHEST, GILT, jewel(3.18, 7.65, 0, .84, 3.37, 1.83));
  add(CHEST, LIGHT, jewel(3.63, 7.65, 0, .62, 1.79, .97));
  add(CHEST, GILT, rim(2.9, 10.02, .36));
  add(CHEST, MAIL, plate(1.6, 2, 10.72, 2.5));

  // Closed visor, brow, cheek guards and the two houses' swept crests.
  add(HELM, MAIL, shell(.26, -.1, 0, 2.32, 2.64, 2.05));
  add(HELM, ENAMEL, shell(-.3, .64, 0, 2.43, 2.45, 2.33));
  add(HELM, GILT, jewel(2.42, -.5, 0, .68, 2.11, .48, -.13));
  add(HELM, LIGHT, jewel(2.21, 1.93, 0, .52, 1.37, .42, .2));
  for (let i = 0; i < (cold ? 4 : 7); i++) {
    const a = i * .3;
    add(HELM, i % 2 ? GILT : ENAMEL, jewel(-.4 - 2 * Math.sin(a), 2.1 * Math.cos(a) + .7, 0,
      cold ? .85 : .7, (cold ? 5.8 : 4.32) - .34 * i, .73, a + .34));
  }
  for (let side = 0; side < 2; side++) {
    const s = side ? -1 : 1;
    add(HELM, LIGHT, shell(1.52, .15, 1.28 * s, 1.37, .24, .66, -.27));
    add(HELM, GILT, shell(1.1, .81, 1.4 * s, 1.95, .37, .81, -.27));
    add(HELM, GILT, jewel(.34, -.9, 1.91 * s, 1.57, 2.24, .51, .49));
    add(HELM, LIGHT, jewel(-1.34, 1.4, 2.1 * s, .34, 2.58, .28, .93));
    for (let i = 0; i < 3; i++) {
      // Long split mantle. The loose ends ripple in the water.
      add(CHEST, SILK, jewel(-9.25, 7.55 - i * 2.1, (2 - i * .7) * s,
        1.7, 10.5 - i * .8, .37, 1.34 - .17 * i));
    }

    const arm = ARM + side * 3, leg = LEG + side * 3;
    add(arm, MAIL, shell(0, -2.1, 0, 1.63, 4.2, 1.63));
    add(arm, ENAMEL, shell(0, 0, 0, 2.58, 2.69, 2.58));
    add(arm, GILT, rim(2.54, -.51, .27));
    add(arm, LIGHT, rim(2.28, -1.25, .17));
    add(arm, GILT, rim(1.53, -3.75, .2));
    add(arm + 1, MAIL, shell(0, -1.59, 0, 1.39, 3.15, 1.39));
    add(arm + 1, ENAMEL, plate(1.85, 1, -2.86, 4.3));
    for (const [r, y] of [[1.88,-.72],[1.67,-1.7],[1.12,-4.88]]) add(arm + 1, GILT, rim(r, y, .2));
    add(arm + 1, LIGHT, rim(1.57, -2.26, .21));
    add(arm + 2, MAIL, shell(0, 0, 0, 1.32, 1.26, 1.12));
    for (let i = -1; i <= 1; i++) add(arm + 2, GILT, shell(i * .64, .23, .6, .35, .89, .61));

    add(leg, MAIL, shell(0, -3.45, 0, 1.84, 5.21, 1.84));
    add(leg, ENAMEL, plate(2.41, 2.04, -1.47, 3.7));
    add(leg, GILT, rim(2.06, -3.33, .24));
    add(leg + 1, GILT, shell(0, 0, 0, 1.77, 1.72, 1.77));
    add(leg + 1, ENAMEL, plate(1.92, .94, -4.07, 6.37));
    add(leg + 1, LIGHT, rim(1.83, -1.73, .21));
    add(leg + 1, GILT, rim(1.15, -6.42, .24));
    add(leg + 2, MAIL, shell(1, -.42, 0, 2.35, 1.06, 1.22));
    add(leg + 2, GILT, jewel(2.72, -.52, 0, 1.63, .82, 1.13));
    add(leg + 2, ENAMEL, jewel(-2.4, .5, 0, 1, 3.84, .38, .88));
  }

  // Model the fork along +X, with the origin at the fist and the central
  // prong's point exactly TIP units ahead of it.
  const shaft = (a, b, r) => new T.CylinderGeometry(r, r, b - a, light ? 6 : 12).rotateZ(-Math.PI / 2).translate((a + b) / 2, 0, 0);
  add(SPEAR, GILT, shaft(-7.5, 10.3, .46));
  add(SPEAR, LIGHT, jewel(-7.7, 0, 0, 1.72, .81, .81));
  for (const x of [-6.1, -2, 2, 7, 8.2]) add(SPEAR, LIGHT, shaft(x, x + .49, .57));
  for (const s of [-1, 0, 1]) {
    if (s) add(SPEAR, GILT, jewel(10.3, s * 1.9, 0, 3.84, .85, .73, s * .79));
    const x = s ? 12.48 : TIP - 4.22;
    add(SPEAR, GILT, jewel(x - 1, 3.56 * s, 0, 4.3, 1.14, .73));
    add(SPEAR, LIGHT, jewel(x, 3.56 * s, 0, s ? 3.54 : 4.22, .72, .91));
  }
  return mergeGeometries(parts);
}

const vertexShader = /* glsl */ `
  uniform mat4 pose[16];
  uniform float seconds;
  attribute float joint, finish;
  varying float kind;
  varying vec3 n, p;
  void main() {
    mat4 m = modelMatrix * pose[int(joint)];
    vec3 v = position;
    if (finish == 4.) {
      float loose = smoothstep(2., 17., -v.x);
      v.y += loose * (sin(seconds * 3.1 + v.x * .44 + v.z) * 1.82 - 3.);
      v.z += loose * sin(seconds * 2.1 + v.x * .52) * 1.54;
    }
    n = mat3(m) * normal;
    p = (m * vec4(v, 1.)).xyz;
    kind = finish;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;

const fragmentShader = /* glsl */ `
  ${SKY_GLSL}
  uniform vec3 enamel, flame;
  uniform float charge;
  varying float kind;
  varying vec3 n, p;
  void main() {
    vec3 N = normalize(n), V = normalize(cameraPosition - p);
    vec3 L = normalize(vec3(.34,.85,.55));
    float rim = pow(1. - max(dot(N,V),0.), 2.7);
    float sun = max(dot(N,L),0.);
    float spec = max(dot(N,normalize(V+L)),0.);
    vec3 base = kind < .5 ? vec3(.026,.041,.078) : kind < 1.5 ? vec3(1.,.52,.115) : enamel;
    vec3 light = vec3(.45,.52,.68) + vec3(1.,1.36,1.6) * sun + vec3(.8,.18,.032) * max(-N.y,0.);
    vec3 c = base * light + (base + .18) * (pow(spec,33.) * 2.3 + pow(spec,6.)*.48);
    c += flame * (.35 + charge * .36) * rim;
    if (kind > 3.5) c = enamel * 1.8 + flame * (.15 + rim * .27);
    else if (kind > 2.5) c = flame * (2.2 + charge * 4.);
    gl_FragColor = vec4(applyAir(c,cameraPosition,p-cameraPosition),1.);
  }`;

const lightVertexShader = /* glsl */ `
  ${LIGHT_AIR_GLSL}
  uniform mat4 pose[16];
  uniform vec3 enamel, flame, uFogParams, uRange;
  uniform float seconds, charge;
  attribute float joint, finish;
  varying vec3 vColor;
  void main() {
    mat4 m = modelMatrix * pose[int(joint)];
    vec3 v = position;
    if (finish == 4.) {
      float loose = smoothstep(2., 17., -v.x);
      v.y += loose * (sin(seconds * 3.1 + v.x * .44 + v.z) * 1.82 - 3.);
      v.z += loose * sin(seconds * 2.1 + v.x * .52) * 1.54;
    }
    vec3 N = normalize(mat3(m) * normal);
    vec3 wp = (m * vec4(v, 1.)).xyz;
    vec3 ray = wp - cameraPosition;
    float dist = length(ray);
    vec3 V = -ray / max(dist, .001);
    vec3 L = normalize(vec3(.34,.85,.55));
    float rim = pow(1. - max(dot(N,V),0.), 2.7);
    float sun = max(dot(N,L),0.);
    float spec = max(dot(N,normalize(V+L)),0.);
    vec3 base = finish < .5 ? vec3(.026,.041,.078) : finish < 1.5 ? vec3(1.,.52,.115) : enamel;
    vec3 light = vec3(.45,.52,.68) + vec3(1.,1.36,1.6) * sun + vec3(.8,.18,.032) * max(-N.y,0.);
    vec3 c = base * light + (base + .18) * (pow(spec,33.) * 2.3 + pow(spec,6.)*.48);
    c += flame * (.35 + charge * .36) * rim;
    if (finish > 3.5) c = enamel * 1.8 + flame * (.15 + rim * .27);
    else if (finish > 2.5) c = flame * (2.2 + charge * 4.);
    float k = uFogParams.y, a = exp(-max(cameraPosition.y - uFogParams.z, -20.) * k), t = ray.y * k;
    float airK = clamp(a * (abs(t) > .001 ? (1. - exp(-t)) / t : 1.), .05, 6.);
    float f = 1. - (1. - smoothstep(uRange.x, uRange.y, dist)) * exp(-uFogParams.x * dist * airK * smoothstep(0., 90., dist));
    vec3 d = ray / max(dist, .001); d.y = abs(d.y) * .45;
    vColor = mix(c, lightAir(normalize(d)), f);
    gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
  }`;

const lightFragmentShader = `varying vec3 vColor; void main() { gl_FragColor = vec4(vColor, 1.); }`;

const { smoothstep } = T.MathUtils;
const grip = V(), pole = V(), target = V(), start = V(), shoulder = V(), forward = V();
const identity = new T.Quaternion();

// Joint matrices live in the plane of the duel. Mirroring the mesh gives
// the opponent opposite handedness without reversing elbow or knee bends.
class Champion {
  constructor(cold) {
    this.cold = cold;
    this.bones = Array.from({ length: JOINTS }, () => new T.Object3D());
    this.uniforms = {
      ...ATMOS, seconds: { value: 0 }, charge: { value: 0 },
      pose: { value: this.bones.map(b => b.matrixWorld) },
      enamel: { value: new T.Color(cold ? 0x007c93 : 0xb91b4b) },
      flame: { value: new T.Color(cold ? 0x19eeff : 0xff681a) },
    };
    this.fullGeo = armour(cold, false);
    this.fullGeo.boundingSphere = new T.Sphere(V(), 112);
    this.liteGeo = null;
    this.fullMat = new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms });
    this.liteMat = null;
    this.mesh = new T.Mesh(this.fullGeo, this.fullMat);
    this.mesh.scale.x = cold ? 1 : -1;
    for (const i of [ARM, ARM + 3, LEG, LEG + 3]) {
      this.bones[i].add(this.bones[i + 1]);
      this.bones[i + 1].position.y = i >= LEG ? -8 : -5.5;
    }
  }

  limb(i, length, hinge) {
    const b = this.bones;
    b[i].position.copy(start);
    solveLimb(b[i], b[i + 1], start, target, pole, length, length, hinge, identity);
    b[i].updateMatrixWorld();
    b[i + 2].position.set(0, -length, 0).applyMatrix4(b[i + 1].matrixWorld);
    b[i + 2].updateMatrixWorld();
  }

  update(age, time) {
    const b = this.bones, hips = b[HIPS], chest = b[CHEST], helm = b[HELM], spear = b[SPEAR];
    const phase = this.cold ? 0 : 2.37, idle = Math.sin(time * 2.84 + phase);
    const feint = smoothstep(age, -2.04 + phase * .1, -1.63 + phase * .1) * (1 - smoothstep(age, -1.32 + phase * .1, -.95 + phase * .1));
    const wind = smoothstep(age, -1.04, -.55);
    const lunge = smoothstep(age, -.55, 0);
    const retreat = smoothstep(age, .025, .72);
    const strike = lunge - retreat, guard = wind - lunge;
    const drift = 1 - wind + retreat;
    const reach = strike + feint * .44;
    const pitch = (.45 + .16 * idle) * drift + (this.cold ? .96 : -.52) * guard - .55 * feint;
    this.uniforms.seconds.value = time;
    this.uniforms.charge.value = wind * (1 - smoothstep(age, .03, .6));

    hips.position.set(-43 - idle * 3 - guard * 5 + feint * 9, -10 + 2.1 * idle + guard * (this.cold ? 4 : -4), -3);
    chest.rotation.set(0, -.53 + reach * .86 - guard * .34, -.13 - reach * .44 + guard * .34, 'YZX');
    shoulder.set(0, 8.76, 4.6).applyQuaternion(chest.quaternion);
    grip.set(5.4 + 5 * reach - 1.8 * guard, -4 + 4 * reach + 2.3 * guard, 2.4 - 2.55 * reach + 2.55 * guard);
    spear.rotation.set(0, .16, pitch, 'YXZ');
    forward.set(TIP, 0, 0).applyQuaternion(spear.quaternion);
    // Drive the hips toward the exact position needed to put the tips at
    // the origin. The elbow bends to keep the hand wrapped round the haft.
    hips.position.lerp(target.copy(forward).add(shoulder).add(grip).negate(), strike);
    chest.position.copy(hips.position);
    helm.position.set(.28, 13.27, 0).applyQuaternion(chest.quaternion).add(hips.position);
    helm.rotation.set(.07 * idle, -.22 + reach * .14, -.16 - .12 * reach + .15 * guard);
    spear.position.copy(hips.position).add(shoulder).add(grip);
    for (let i = 0; i < ARM; i++) b[i].updateMatrixWorld();

    start.copy(shoulder).add(chest.position);
    target.copy(spear.position);
    pole.set(-.45, -1, .66);
    b[ARM + 2].quaternion.copy(spear.quaternion);
    this.limb(ARM, 5.5, 1);

    start.set(0, 8.76, -4.6).applyQuaternion(chest.quaternion).add(chest.position);
    target.set(7 - 15 * strike, -3 - 2 * idle, -3).add(start);
    pole.set(-1, -1, -.75);
    this.limb(ARM + 3, 5.5, 1);

    for (let j = 0; j < 2; j++) {
      const s = j ? -1 : 1, i = LEG + 3 * j;
      start.copy(hips.position);
      start.z += s * 1.97;
      target.set(-3 - 6 * reach + s * (4 + idle * 1.52), -10 + s * 2.5 + reach * 5, s * 3.7).add(start);
      pole.set(1, .35, s * .32);
      b[i + 2].rotation.z = -.75 - .95 * reach;
      this.limb(i, 8, -1);
    }
  }
}

export class Fighters {
  constructor(center) {
    this.root = new T.Group();
    this.root.position.fromArray(center);
    this.pair = [new Champion(true), new Champion(false)];
    for (const fighter of this.pair) this.root.add(fighter.mesh);
    this.update(-Infinity, 0);
  }

  setQuality(q) {
    this.reach = q.light ? q.distance + 80 : 570;
    for (const fighter of this.pair) {
      if (q.light && !fighter.liteGeo) {
        fighter.liteGeo = armour(fighter.cold, true);
        fighter.liteGeo.boundingSphere = new T.Sphere(V(), 112);
      }
      if (q.light && !fighter.liteMat) {
        fighter.liteMat = new T.ShaderMaterial({ vertexShader: lightVertexShader, fragmentShader: lightFragmentShader, uniforms: fighter.uniforms });
      }
      fighter.mesh.geometry = q.light ? fighter.liteGeo : fighter.fullGeo;
      fighter.mesh.material = q.light ? fighter.liteMat : fighter.fullMat;
    }
  }

  update(age, time) {
    for (const fighter of this.pair) fighter.update(age, time);
  }

  dispose() {
    for (const fighter of this.pair) {
      fighter.fullGeo.dispose();
      fighter.liteGeo?.dispose();
      fighter.fullMat.dispose();
      fighter.liteMat?.dispose();
    }
  }
}
