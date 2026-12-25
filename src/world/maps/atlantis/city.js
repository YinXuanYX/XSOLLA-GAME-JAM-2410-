import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { made } from '../../../core/made.js';
import { rng } from '../../../core/noise.js';
import { ATMOS, LIGHT_AIR_GLSL, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { palace, stands, terrace, lathe, tier, gap } from './architecture.js';

const TAU = Math.PI * 2;
const STONE = 0, PEARL = 1, GOLD = 2, JADE = 3, HONEY = 4, AQUA = 5;
const WINDOWS = 6, SEATS = 7, PIT = 8, PENNANT = 9, SAND = 10;
const outerPalaceProfile = [
  [24,-176], [18,-70], [19,-24], [14,-12], [14,3], [19,9], [13,12], [12,26], [10,34], [2,40], [0,54],
];

const _vp = new T.Matrix4(), _frustum = new T.Frustum(), _boatSphere = new T.Sphere();

// The quay faces a fortified sea gate. Chevron mouldings frame the royal seal.
function seawall(add, light = false) {
  const box = (kind, x, y, z, w, h, d) => add(kind, new T.BoxGeometry(w,h,d).translate(x,y,z));
  box(STONE, 0,0,0,620,300,16);
  for (const y of [-25,10,108,127,145]) {
    box(JADE, 0,y,-10,620,8,6);
    box(GOLD, 0,y+3,-13,620,1.4,2);
    box(AQUA, 0,y-2,-13,620,.55,2);
  }
  const dn = light ? 6 : 8, tTub = light ? 4 : 6, tSeg = light ? 10 : 24;
  for (let i = -7; i <= 7; i++) {
    const x = 40*i;
    for (const side of i === -7 ? [-1,1] : [1]) {
      const px = x + side*20;
      add(PEARL, drum(4,235,10,2,dn).translate(px,0,-13));
      add(GOLD, jewel(4,16).translate(px,128,-13));
      for (const y of [9,99,110]) add(GOLD, drum(4,3,y,4,dn).translate(px,0,-13));
    }
    if (!i) continue;
    for (let j=-1;j<=1;j++) {
      box(JADE,x+j*7,55,-10,6,75,5);
      box(AQUA,x+j*7,55,-13,1.1,50-15*Math.abs(j),2);
    }
    add(GOLD, new T.TorusGeometry(12,1.1,tTub,tSeg,Math.PI).translate(x,81,-14));
    add(HONEY,jewel(3,6).translate(x,82,-14));
  }
  for (const r of [27,31,33]) add(r===31?AQUA:GOLD,new T.TorusGeometry(r,1.05,tTub,light?24:64).translate(0,61,-19));
  for (const x of [-10,0,10]) {
    box(GOLD,x,x?66:58,-20,2.4,x?13:36,3);
    add(HONEY,jewel(3,6).translate(x,x?73:79,-20));
  }
  box(GOLD,0,59,-20,22,3,3);
}

function viaduct(add, light = false) {
  const rail = (kind,y,z,h,d) => add(kind,new T.BoxGeometry(540,h,d).translate(0,y,z));
  rail(STONE,-2,0,4,19);
  const seg = light ? 8 : 22, tub = light ? 3 : 6, col = light ? 4 : 8;
  for (const z of [-9,9]) {
    rail(GOLD,-1,z,1,1.7);
    rail(AQUA,.2,z,.45,.62);
    for (let i=-4;i<=4;i++) {
      const x = i*60;
      add(JADE,new T.TorusGeometry(30,3.6,tub,seg,Math.PI).translate(x,-33,z));
      add(GOLD,new T.TorusGeometry(27,1,light?3:4,light?6:seg,Math.PI).translate(x,-33,z));
      add(PEARL,drum(5,112,-59,2.7,col).translate(x+30,0,z));
      add(HONEY,jewel(1,3).translate(x+30,2,z));
    }
  }
}

// Local +X is the bow. Two fin profiles distinguish skiffs from long ferries.
function skiff(add, ferry, light = false) {
  const length = ferry ? 9 : 5;
  const hull = (x,y,z) => new T.SphereGeometry(1,light?7:12,light?4:6).scale(x,y,z);
  add(ferry ? STONE : PEARL,hull(length,1.45,2.3));
  add(JADE,hull(length*.71,1.6,1.8).translate(0,.57,0));
  add(GOLD,hull(length*1.04,.23,2.5));
  for (const side of [-1,1]) {
    add(GOLD,new T.OctahedronGeometry(1).scale(3,.38,2.6).rotateY(-side*.72).translate(-length*.56,0,side*2.8));
    add(AQUA,light ? jewel(1.3,.4).scale(1,1,.53/1.3).translate(-length*.85,0,side*1.18) : hull(1.3,.4,.53).translate(-length*.85,0,side*1.18));
    add(ferry?HONEY:AQUA,new T.ConeGeometry(.32,8,light?4:6).rotateZ(Math.PI/2).translate(-length*.85-4,0,side*1.18));
    if (light) add(AQUA,new T.BoxGeometry(length*.84,.36,.32).translate(0,1,side*1.46));
    else for(let j=-2;j<=2;j++) add(AQUA,hull(.42,.26,.3).translate(j*length*.19,1,side*1.46));
  }
  add(HONEY,light ? jewel(1,.38).scale(1,1,.57).translate(length*.91,.32,0) : hull(1,.38,.57).translate(length*.91,.32,0));
}

function reef(add, rock, light = false) {
  add(SAND, light ? lightMesa() : rock.clone());
  const random = rng(271);
  for (let i=0;i<21;i++) {
    const a=i*2.4, r=random.range(4,15), x=r*Math.sin(a), z=r*Math.cos(a);
    const height=random.range(3,13);
    if (i%3) {
      for(let j=-2;j<=2;j++) {
        const h=height*random.range(.66,1.2);
        if (light && j !== -2 && j !== 0 && j !== 2) continue;
        const stem = g => g.rotateZ(j*.23).rotateY(a).translate(x,-3,z);
        if (light) {
          add(JADE,stem(jewel(.85,(h+3)*.5).translate(0,h*.5,0)));
          add(i%2?AQUA:HONEY,stem(jewel(1.2,.9).translate(0,h+1.5,0)));
        } else {
          add(JADE,stem(drum(.5,h+3,h*.5,.95,6)));
          add(i%2?AQUA:HONEY,stem(drum(1,.75,h+1.5,1,7)));
        }
      }
    } else {
      // Flat, layered table corals and tall sea fans.
      for(let j=0;j<(light?2:4);j++) add(j%2?JADE:PEARL,drum(3.6-j*.8,.65,j*(light?2.2:1.5),4-j*.8,light?4:9).translate(x,j-2,z));
      for(let j=-3;j<=3;j++) {
        if (light && Math.abs(j) % 2 === 1) continue;
        add(PENNANT,jewel(light?1.35:.94,height*.72).scale(1,1,.19)
          .translate(0,height*.6,0).rotateZ(j*.29).rotateY(a).translate(x,1,z));
      }
    }
  }
}

function lightMesa() {
  const g = lathe([[36,-185],[31,-62],[24,-39],[27,-27],[19,-11],[20,-6],[14,-2],[10,1],[0,2]], 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(x, z), k = 1 + .13 * Math.cos(a * 5) + .07 * Math.sin(a * 8 + y * .16);
    p.setXYZ(i, x * k, y + 2.1 * Math.sin(x * .33 + z * .18), z * k);
  }
  g.computeVertexNormals();
  return g;
}

function ridgeMatrices(base) {
  const random = rng(619), out = [], m = new T.Matrix4(), pos = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3();
  for (const side of [-1, 1]) for (let i = 0; i < 20; i++) {
    const r = random.range(1.3, 2.7), sy = random.range(.9, 1.6);
    pos.set(side * random.range(165, 275), random.range(-152, -45), -570 - i * 17);
    s.set(r, sy, r);
    out.push(m.compose(pos, q, s).clone().premultiply(base));
  }
  return out;
}

// One indexed draw per family, with the finish baked into the vertices.
function sculpt(build) {
  const parts = [];
  build((finish, geometry) => {
    if (!geometry.index) geometry.setIndex(Array.from({ length: geometry.attributes.position.count }, (_, i) => i));
    geometry.deleteAttribute('uv');
    geometry.setAttribute('aFinish', new T.BufferAttribute(new Uint8Array(geometry.attributes.position.count).fill(finish), 1));
    parts.push(geometry);
  });
  return mergeGeometries(parts);
}
const drum = (r, h, y, top = r, n = 32) => new T.CylinderGeometry(top, r, h, n).translate(0, y, 0);
const jewel = (r, h) => new T.OctahedronGeometry(1).scale(r, h, r);
const circle = (n, make) => { for (let i = 0; i < n; i++) make(i * TAU / n, i); };

// Concentric stepped arcades carry a turquoise dome with twelve gilded ribs.
function citadel(add, near, light = false) {
  const seg = near ? (light ? 12 : 36) : (light ? 8 : 12);
  const band = light ? seg : 32;
  add(WINDOWS, lathe(light ? outerPalaceProfile : palace, seg));
  add(STONE, lathe([[29,-400],[24,-176]], light ? 8 : 12));
  add(JADE, lathe([[12.4,28],[11,34],[7,38],[2,41],[0,47]], seg));
  add(GOLD, drum(3, 16, 48, 0, light ? 6 : 8));
  add(AQUA, drum(19.1, 1.55, 8.6, 19.1, band));
  add(GOLD, drum(14.1, 2, 26, 14.1, band));
  add(PEARL, drum(15.5, 4, 4.1, 19.6, band));
  if (!near) return;
  add(AQUA, drum(13.5, 1.2, 24.2, 13.5, band));
  add(GOLD, drum(19.6, 1.1, 6.4, 19.6, band));
  add(GOLD, drum(19.6, 0.65, 9.8, 19.6, band));
  add(PEARL, drum(20, 4, -23, 19.8, band));
  add(GOLD, drum(20.3, 0.8, -21, 20.3, band));
  add(HONEY, jewel(1.9, 4.7).translate(0, 53, 0));
  const c1 = light ? 4 : 7, c2 = light ? 4 : 6;
  const bar = (w, h, y) => new T.BoxGeometry(w, h, w).translate(0, y, 0);
  circle(12, (a, i) => {
    const flank = (g, r) => g.translate(0, 0, r).rotateY(a);
    add(PEARL, flank(light ? bar(1.7, 14, 17.2) : drum(1.15, 14, 17.2, 0.74, c1), 13.4));
    add(GOLD, flank(light ? bar(2.8, 1.4, 23.4) : drum(1.6, 1.4, 23.4, 1.78, c1), 13.4));
    add(GOLD, flank((light ? bar(0.9, 12, 0) : drum(0.64, 12, 0, 0.28, c2)).rotateX(-0.46).translate(0, 33, 0), 10.2));
    add(GOLD, flank((light ? bar(2.4, 27, -7.4) : drum(1.9, 27, -7.4, 0.86, c2)).rotateX(-0.18), 17));
    add(i % 2 ? AQUA : HONEY, flank(jewel(1.8, 7).translate(0, -9, 0), 18.9));
    if (i % 2) return;
    add(PEARL, flank(drum(4, 39, -44, 3, c1), 19));
    add(GOLD, flank(drum(3, 20, -15, 0, c1), 20));
  });
}

function wheel(add, hot, light = false) {
  const lit = hot ? HONEY : AQUA;
  const tub = light ? 5 : 8, seg = light ? 28 : 72;
  const ring = (f, r, t, z) => add(f, new T.TorusGeometry(r, t, tub, seg).translate(0, 0, z));
  ring(hot ? STONE : JADE, 42, 4, 0);
  ring(GOLD, 38.6, 0.86, 1.7);
  ring(GOLD, 45.6, 0.67, 1.3);
  ring(lit, 42, 0.47, 4);
  ring(GOLD, 49, 0.42, 0);
  circle(light ? 16 : 32, (a, i) => {
    const radial = (g, r, z) => g.translate(0, r, z).rotateZ(a);
    add(GOLD, radial(new T.BoxGeometry(light ? 1.1 : 0.74, 9.8, 5.8), 44.4, 0));
    add(lit, radial(jewel(light ? 1.45 : 1.21, 2.1), 42, 4.3));
    if (i % (light ? 2 : 4)) return;
    add(GOLD, radial(jewel(4, i % (light ? 4 : 8) ? 10 : 15), 51.6, 0));
    add(lit, radial(jewel(2.3, 6.4), 51.6, 2.4));
  });
}

function spear(add, light = false) {
  const dn = light ? 8 : 12, rn = light ? 10 : 32;
  add(GOLD, drum(5, 103, 3.5, 2, dn));
  add(STONE, drum(11, 16, -32, 7, rn));
  for (const y of [-24, -22, 23, 25, 45]) add(HONEY, drum(4.75, 1.1, y, 4.75, rn));
  for (const x of [-12, 0, 12]) {
    const h = x ? 52 : 69.5;
    if (x) add(GOLD, drum(2.8, 21, 0, 2, light ? 6 : 8).rotateZ(-Math.sign(x) * 0.62).translate(x / 2, 32, 0));
    add(GOLD, jewel(5.3, 18).translate(x, h - 3, 0));
    add(HONEY, jewel(2.2, 11).translate(x, h - 3, 3.5));
    add(HONEY, jewel(2.2, 11).translate(x, h - 3, -3.5));
  }
}

function lightTerrace(sides) {
  const end = new T.Shape(stands.map(([r, y]) => new T.Vector2(r, y)));
  return mergeGeometries([tier(stands, sides), ...[gap, Math.PI - gap].map(a =>
    new T.ShapeGeometry(end).rotateY(a - Math.PI / 2))]);
}

function coliseum(add, light = false) {
  const seg = light ? 28 : 100;
  add(STONE, light ? lightTerrace(seg) : terrace());
  for (const [r, y, width, rise] of [[177,-27,20,29],[203,11,27,32]]) {
    add(SEATS, tier([[r - 0.45,y],[r + width - 0.45,y + rise]], seg));
    for (const f of [0, 0.5, 1]) {
      const x = r + width * f - 1, b = y + rise * f;
      add(f === 0.5 ? GOLD : HONEY, tier([[x,b - 1],[x,b + 0.5],[x + 2,b + 0.5]], seg));
    }
  }
  for (const [r, y] of [[167,-28],[202,5],[241,54]]) {
    add(GOLD, tier([[r,y - 2],[r,y + 2],[r + 3,y + 2]], seg));
    add(HONEY, tier([[r - 0.5,y - 0.8],[r - 0.5,y + 0.8]], seg));
  }
  for (let i = 0; i <= 32; i++) {
    const a = gap + (Math.PI - 2 * gap) * i / 32;
    const at = (g, r) => g.translate(0, 0, r).rotateY(a);
    add(PEARL, at(drum(4.4, 39, -42, 2.8, light ? 4 : 7), 168));
    add(GOLD, at(drum(2, 49, 25, 1.1, light ? 4 : 6).rotateX(0.66), 214));
    add(GOLD, at(drum(5, 22, 55, 3, light ? 4 : 8), 236));
    add(HONEY, at(jewel(4, i % 4 ? 10 : 22).translate(0, 67, 0), 236));
    if (i % 2) continue;
    add(PENNANT, at(new T.PlaneGeometry(10, 39, light ? 2 : 5, light ? 4 : 12).translate(0, 30, 0), 203));
    add(GOLD, at(new T.BoxGeometry(13, 1, 36).translate(0, 50, 0), 220));
  }
}

function dais(add, light = false) {
  const seg = light ? 28 : 100;
  add(PIT, drum(169, 40, -20, 169, light ? 32 : 96));
  for (const r of [18, 42, 80, 146, 154]) {
    add(GOLD, new T.TorusGeometry(r, 0.6, light ? 3 : 5, seg).rotateX(Math.PI / 2));
  }
  circle(24, a => {
    add(GOLD, jewel(3.5, 34).rotateX(Math.PI / 2).scale(1, 0.22, 1).translate(0, 0, 110).rotateY(a));
    add(HONEY, jewel(2, 16).rotateX(Math.PI / 2).scale(1, 0.25, 1).translate(0, 0.6, 110).rotateY(a));
  });
}

const vertexShader = /* glsl */ `
attribute float aFinish;
uniform vec3 uClock;
varying vec3 vP, vN, vLocal;
varying float vKind;
void main(){
  mat4 m = modelMatrix * instanceMatrix;
  vec3 p = position;
  if(aFinish == 9.) {
    float loose = clamp((49.5 - p.y) / 39., 0., 1.);
    p.xz *= 1. - loose * (.036 + .014 * sin(p.y * .21 + p.x + 2.5 * uClock.x));
    p.y += loose * loose * 2.5 * sin(p.x + uClock.x);
  }
  vP = (m * vec4(p, 1.)).xyz;
  vLocal = position;
  vKind = aFinish;
  vN = normalize(mat3(m) * normal);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;

const lightVertexShader = /* glsl */ `
${LIGHT_AIR_GLSL}
uniform vec3 uFogParams, uRange;
attribute float aFinish;
varying vec3 vLocal, vLight, vBase;
varying vec4 vAir, vGrain;
varying float vKind;
void main(){
  mat4 m = modelMatrix * instanceMatrix;
  vec3 p = position;
  if(aFinish == 9.) {
    float loose = clamp((49.5 - p.y) / 39., 0., 1.);
    p.xz *= 1. - loose * (.036 + .014 * sin(p.y * .21 + p.x + 2.5 * uClock.x));
    p.y += loose * loose * 2.5 * sin(p.x + uClock.x);
  }
  vec3 wp = (m * vec4(p, 1.)).xyz;
  vec3 N = normalize(mat3(m) * normal);
  vec3 ray = wp - cameraPosition;
  float dist = length(ray);
  vec3 V = -ray / max(dist, 0.001);
  if (dot(N, V) < 0.) N = -N;
  float sun = max(dot(N, uSunDir), 0.);
  float spec = max(dot(N, normalize(V + uSunDir)), 0.);
  float rim = pow(max(1. - abs(dot(V, N)), 0.), 3.);
  float depth = smoothstep(-270., -65., wp.y);
  float pit = 1. - smoothstep(185., 360., abs(wp.z + 1120.));
  vec3 light = vec3(.17,.35,.48) * (.57 + .43 * N.y) + vec3(.81,1.27,1.38) * sun;
  light *= .48 + .52 * depth;
  light += pit * vec3(1.,.20,.046) * (.52 - .44 * N.y);
  float k = uFogParams.y, a = exp(-max(cameraPosition.y - uFogParams.z, -20.) * k), t = ray.y * k;
  float airK = clamp(a * (abs(t) > .001 ? (1. - exp(-t)) / t : 1.), .05, 6.);
  float f = 1. - (1. - smoothstep(uRange.x, uRange.y, dist)) * exp(-uFogParams.x * dist * airK * smoothstep(0., 90., dist));
  vec3 d = ray / max(dist, .001);
  d.y = abs(d.y) * .45;
  vAir = vec4(lightAir(normalize(d)) * f, 1. - f);
  float sh = 1.7 * pow(spec, 31.) + .61 * rim;
  vec3 hot = vec3(4., .64, .068), blue = vec3(.08, 2.7, 3.4);
  vec3 albedo = vec3(.035,.085,.124), glow = vec3(0.);
  float metal = .12;
  if(aFinish < 1.5) {
    if(aFinish > .5) albedo = vec3(.62,.85,.81);
  } else if(aFinish < 2.5) {
    albedo = vec3(.96,.53,.135); glow = vec3(.23,.068,.015); metal = 1.;
  } else if(aFinish < 3.5) {
    albedo = vec3(.022,.30,.32); metal = .73; glow = vec3(.01,.14,.16) * rim;
  } else if(aFinish < 5.5) {
    glow = (aFinish < 4.5 ? hot : blue) * (.91 + .15 * sin(uClock.x * 2.5 + wp.y * .31));
  } else if(aFinish > 9.5) {
    albedo = vec3(.076,.28,.31) * .85; glow = vec3(.013,.18,.22) * .25;
  }
  vBase = albedo * light + glow + metal * sh * (albedo + vec3(.32,.51,.64));
  vLight = light;
  vGrain = vec4((wp.xz + wp.y * vec2(.55, -.31)) * .033, dot(albedo, vec3(.13,.44,.47)), sun + .24);
  vLocal = position;
  vKind = aFinish;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.);
}`;

const lightFragmentShader = /* glsl */ `
uniform sampler2D tGrain;
uniform vec3 uClock;
uniform float cheer;
varying vec3 vLocal, vLight, vBase;
varying vec4 vAir, vGrain;
varying float vKind;
float hash(vec2 p){
  vec3 a = fract(p.xyx * vec3(.143, .117, .257));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x + a.y) * a.z);
}
void main(){
  #ifdef FLAT
    vec3 light = vLight;
  #else
    // The net of light that the waves throw on everything.
    float t = uClock.x;
    vec2 u = vGrain.xy * 10.;
    u += .75 * sin(u.yx * .59 - t * .73);
    float c = sin(u.x + t) + cos(u.y - t * .64) + .66 * sin(u.x + u.y + t * .82);
    vec3 net = vec3(.26,.87,.94) * vGrain.w / (1. + 62. * c * c), light = vLight + net;
  #endif
  if (vKind < 5.5 || vKind > 9.5) {
    #ifdef FLAT
      vec3 col = vBase;
      if (vKind > 9.5) {
        vec4 g = texture2D(tGrain, vGrain.xy);
        col = vec3(.076,.28,.31) * (.37 + g.r) * vLight + vec3(.013,.18,.22) * smoothstep(.49,.8,g.r);
      }
      gl_FragColor = vec4(col * vAir.a + vAir.rgb, 1.);
    #else
      vec4 g = texture2D(tGrain, vGrain.xy);
      vec3 col = vKind > 9.5
        ? (vec3(.076,.28,.31) * (.37 + g.r) * light + vec3(.013,.18,.22) * smoothstep(.49,.8,g.r))
        : (vBase + net * vGrain.z) * (vKind > 3.5 ? 1. : .59 + .47 * g.b + .37 * g.r);
      gl_FragColor = vec4(col * vAir.a + vAir.rgb, 1.);
    #endif
    return;
  }
  vec3 hot = vec3(4., .64, .068), blue = vec3(.08, 2.7, 3.4);
  vec3 albedo = vec3(.035,.085,.124), glow = vec3(0.);
  if(vKind < 6.5) {
    float a = atan(vLocal.x,vLocal.z);
    float h = vLocal.y;
    vec2 q = vec2(a * 7.639437, (h + 60.) * .225);
    vec2 f = abs(fract(q) - .5);
    float window = (1.-smoothstep(.23,.32,f.x)) * (1.-smoothstep(.27,.40,f.y));
    float seed = hash(floor(q));
    float band = smoothstep(9.,13.,h) * (1. - smoothstep(20.,25.,h));
    glow = mix(blue, hot, step(.83,seed)) * window * (.06 + .56 * seed) + band * vec3(.02,.78,.85);
    albedo += vec3(.015,.13,.14) * (.5 + .5 * cos(a * 36.));
  } else if(vKind < 7.5) {
    vec2 q = vec2(atan(vLocal.x,vLocal.z) * 149., vLocal.y * .68);
    vec2 f = fract(q) - .5;
    float s = hash(floor(q));
    float wave = sin(uClock.x * 3. + q.x * .049 + s * 6.) + cheer * 2.5;
    glow = mix(hot, blue, step(.77,s)) * (1.-smoothstep(.07,.45,length(f))) * (.6 + .46 * wave);
  } else if(vKind < 8.5) {
    float r = length(vLocal.xz);
    float a = atan(vLocal.x, vLocal.z);
    float band = abs(fract(r/37. + .031*cos(12.*a)) - .5);
    float spokes = abs(sin(a * 12. + .17 * sin(r*.12)));
    float lava = max(1.-smoothstep(.08,.19,band), 1.-smoothstep(.012,.044,spokes));
    glow = hot * (.022 + (lava + 1.-smoothstep(8.,18.,r)) * .66) * step(-1.,vLocal.y);
  } else {
    albedo = vec3(.73,.015,.042);
    float bay = (abs(atan(vLocal.x,vLocal.z)) - ${gap}) * ${32 / (Math.PI - 2 * gap)};
    float x = abs(fract(bay + .5) - .5) * ${203 * (Math.PI - 2 * gap) / 32};
    float y = vLocal.y - 30.;
    float emblem = min(max(x,abs(y)-10.),max(abs(x-3.),abs(y-4.)-4.));
    emblem = min(emblem,max(abs(y),x-3.));
    glow = hot * (.04 + .48 * (1.-smoothstep(.27,.57,emblem)));
  }
  vec3 col = albedo * light + glow;
  gl_FragColor = vec4(col * vAir.a + vAir.rgb, 1.);
}`;

const fragmentShader = /* glsl */ `
${SKY_GLSL}
uniform sampler2D tGrain;
uniform float cheer;
varying vec3 vP, vN, vLocal;
varying float vKind;
float hash(vec2 p){
  vec3 a = fract(p.xyx * vec3(.143, .117, .257));
  a += dot(a, a.yzx + 33.33);
  return fract((a.x + a.y) * a.z);
}
void main(){
  float t = uClock.x;
  vec3 N = normalize(vN) * (gl_FrontFacing ? 1. : -1.);
  vec3 V = normalize(cameraPosition - vP);
  float sun = max(dot(N, uSunDir), 0.);
  float spec = max(dot(N, normalize(V + uSunDir)), 0.);
  float rim = pow(max(1. - abs(dot(V, N)), 0.), 3.);
  float depth = smoothstep(-270., -65., vP.y);
  float pit = 1. - smoothstep(185., 360., abs(vP.z + 1120.));
  vec3 hot = vec3(4., .64, .068), blue = vec3(.08, 2.7, 3.4);
  vec3 light = vec3(.17,.35,.48) * (.57 + .43 * N.y) + vec3(.81,1.27,1.38) * sun;
  light *= .48 + .52 * depth;
  light += pit * vec3(1.,.20,.046) * (.52 - .44 * N.y);
  // Refracted sun and the slower secondary ripple move in opposite directions.
  vec2 u = (vP.xz + vP.y * vec2(.55, -.31)) * .33;
  u += .75 * sin(u.yx * .59 - t * .73);
  float c = sin(u.x + t) + cos(u.y - t * .64) + .66 * sin(u.x + u.y + t * .82);
  light += vec3(.26,.87,.94) * (sun + .24) / (1. + 62. * c * c);
  vec3 albedo = vec3(.035,.085,.124), glow = vec3(0.);
  vec4 grain = texture2D(tGrain, (vP.xz + vP.y * vec2(.51,-.72)) * .033);
  float metal = .12;
  if(vKind < 1.5) {
    if(vKind > .5) albedo = vec3(.62,.85,.81);
  } else if(vKind < 2.5) {
    albedo = vec3(.96,.53,.135);
    glow = vec3(.23,.068,.015);
    metal = 1.;
  } else if(vKind < 3.5) {
    albedo = vec3(.022,.30,.32);
    metal = .73;
    glow = vec3(.01,.14,.16) * rim;
  } else if(vKind < 5.5) {
    glow = (vKind < 4.5 ? hot : blue) * (.91 + .15*sin(t*2.5 + vP.y*.31));
  } else if(vKind < 6.5) {
    float a = atan(vLocal.x,vLocal.z);
    float h = vLocal.y;
    vec2 q = vec2(a * 7.639437, (h + 60.) * .225);
    vec2 f = abs(fract(q) - .5);
    float window = (1.-smoothstep(.23,.32,f.x)) * (1.-smoothstep(.27,.40,f.y));
    float seed = hash(floor(q));
    float band = smoothstep(9.,13.,h) * (1. - smoothstep(20.,25.,h));
    glow = mix(blue, hot, step(.83,seed)) * window * (.06 + .56 * seed) + band * vec3(.02,.78,.85);
    albedo += vec3(.015,.13,.14) * (.5 + .5 * cos(a * 36.));
  } else if(vKind < 7.5) {
    // Every gallery has rows of individually blinking spectator lights.
    vec2 q = vec2(atan(vLocal.x,vLocal.z) * 149., vLocal.y * .68);
    vec2 f = fract(q) - .5;
    float s = hash(floor(q));
    float wave = sin(t * 3. + q.x * .049 + s * 6.);
    wave += cheer * (2.5 + 2. * sin(t*8. + q.x*.06 + s));
    glow = mix(hot, blue, step(.77,s)) * (1.-smoothstep(.07,.45,length(f))) * (.6 + .46 * wave);
  } else if(vKind < 8.5) {
    float r = length(vLocal.xz);
    float a = atan(vLocal.x, vLocal.z);
    float band = abs(fract(r/37. + .031*cos(12.*a)) - .5);
    float spokes = abs(sin(a * 12. + .17 * sin(r*.12)));
    float lava = max(1.-smoothstep(.08,.19,band), 1.-smoothstep(.012,.044,spokes));
    glow = hot * (.022 + (lava + 1.-smoothstep(8.,18.,r)) * (.66 + .18 * sin(c+t))) * step(-1.,vLocal.y);
  } else if(vKind < 9.5) {
    albedo = vec3(.73,.015,.042);
    // The same three prongs as the spears around the floor.
    float bay = (abs(atan(vLocal.x,vLocal.z)) - ${gap}) * ${32 / (Math.PI - 2 * gap)};
    float x = abs(fract(bay + .5) - .5) * ${203 * (Math.PI - 2 * gap) / 32};
    float y = vLocal.y - 30.;
    float emblem = min(max(x,abs(y)-10.),max(abs(x-3.),abs(y-4.)-4.));
    emblem = min(emblem,max(abs(y),x-3.));
    glow = hot * (.04 + .48 * (1.-smoothstep(.27,.57,emblem)));
  } else {
    albedo = vec3(.076,.28,.31) * (.37 + grain.r);
    glow = vec3(.013,.18,.22) * smoothstep(.49,.8,grain.r);
  }
  albedo *= .59 + .47 * grain.b + .37 * grain.r;
  vec3 col = albedo * light + glow + metal * (1.7 * pow(spec, 31.) + .61 * rim) * (albedo + vec3(.32,.51,.64));
  gl_FragColor = vec4(applyAir(col, cameraPosition, vP-cameraPosition), 1.);
}`;

export class City {
  constructor(level) {
    this.root = new T.Group();
    this.uniforms = { ...ATMOS, cheer: { value: 0 }, tGrain: { value: detailTexture() } };
    this.material = new T.ShaderMaterial({
      uniforms: this.uniforms, vertexShader, fragmentShader, side: T.DoubleSide,
    });
    this.batches = [];
    this.light = false;
    this.flat = false;
    this.reach = Infinity;
    const boxOf = (geo, m) => {
      const box = geo.boundingBox.clone().applyMatrix4(m);
      if (box.max.y > -315) box.min.y = Math.max(box.min.y, -315);
      return box.expandByScalar(6);
    };
    const batch = (name, build, matrices, { buildLight = null, liteMatrices = null, cull = true } = {}) => {
      if (!matrices.length) return;
      const full = made(`city ${name}`, () => sculpt(build));
      if (!full.boundingBox) full.computeBoundingBox();
      const mesh = new T.InstancedMesh(full, this.material, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      this.root.add(mesh);
      const boxes = matrices.map(m => boxOf(full, m));
      this.batches.push({ name, mesh, full, lite: null, liteMesh: null, buildLight, liteMatrices, liteBoxes: null, matrices, boxes, cull, shown: [], boxOf });
      return mesh;
    };
    const pieces = (name, filter = () => true) => level.placements
      .filter(p => p.name === name && filter(p)).map(p => p.matrix);
    batch('palace', add => citadel(add, true), pieces('pearlPalace'), { buildLight: add => citadel(add, true, true) });
    batch('outer palace', add => citadel(add, false), pieces('outerPalace'), { buildLight: add => citadel(add, false, true) });
    batch('wheel', add => wheel(add, false), pieces('tideWheel', p => p.scale === 1), { buildLight: add => wheel(add, false, true) });
    batch('hot wheel', add => wheel(add, true), pieces('tideWheel', p => p.scale > 1), { buildLight: add => wheel(add, true, true) });
    batch('coliseum', coliseum, pieces('pitTerrace'), { buildLight: add => coliseum(add, true) });
    batch('dais', dais, pieces('pitFloor'), { buildLight: add => dais(add, true) });
    batch('spear', spear, pieces('pitSpear'), { buildLight: add => spear(add, true) });
    batch('sea wall', seawall, pieces('seaWall'), { buildLight: add => seawall(add, true) });
    const rock = level.placements.find(p => p.name === 'reefMesa')?.prefab.geometry;
    if (rock) batch('reef', add => reef(add, rock), pieces('reefMesa'), { buildLight: add => reef(add, rock, true) });
    const ridge = level.placements.find(p => p.name === 'reefRidge');
    if (ridge) batch('ridge', add => add(SAND, ridge.prefab.geometry.clone()), [ridge.matrix], {
      buildLight: add => add(SAND, lightMesa()), liteMatrices: ridgeMatrices(ridge.matrix),
    });
    this.roads = pieces('tideRoad');
    this.roadPos = this.roads.map(m => new T.Vector3().setFromMatrixPosition(m));
    batch('viaduct', viaduct, this.roads, { buildLight: add => viaduct(add, true) });
    this.traffic = [false, true].map(ferry => {
      const name = ferry ? 'ferry' : 'skiff';
      const mesh = batch(name, add => skiff(add, ferry), Array(this.roads.length * 9).fill(new T.Matrix4()), {
        cull: false, buildLight: add => skiff(add, ferry, true),
      });
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      return mesh;
    });
    this.pose = new T.Matrix4();
    this.boatPos = new T.Vector3();
    batch('ground', add => add(SAND, new T.PlaneGeometry(2400, 3000).rotateX(-Math.PI / 2)),
      [new T.Matrix4().makeTranslation(0, -314, -700)], {
        cull: false,
        buildLight: add => add(SAND, new T.PlaneGeometry(2400, 3000, 12, 16).rotateX(-Math.PI / 2)),
      });
  }

  #lightMaterial(flat) {
    const key = flat ? 'flat' : 'low';
    this.liteMats ??= {};
    return this.liteMats[key] ??= new T.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: lightVertexShader, fragmentShader: lightFragmentShader,
      side: T.DoubleSide, defines: flat ? { FLAT: 1 } : {},
    });
  }

  setQuality(q) {
    const light = Boolean(q.light), flat = Boolean(q.flat);
    this.reach = light ? q.distance : Infinity;
    if (light === this.light && flat === this.flat) return;
    this.light = light;
    this.flat = flat;
    const mat = light ? this.#lightMaterial(flat) : this.material;
    for (const b of this.batches) {
      if (light && b.buildLight) b.lite ??= made(`city lite ${b.name}`, () => sculpt(b.buildLight));
      b.shown.length = 0;
      if (b.liteMatrices) {
        if (light) {
          if (!b.liteMesh) {
            if (!b.lite.boundingBox) b.lite.computeBoundingBox();
            b.liteMesh = new T.InstancedMesh(b.lite, mat, b.liteMatrices.length);
            b.liteMesh.frustumCulled = false;
            b.liteBoxes = b.liteMatrices.map(m => b.boxOf(b.lite, m));
            this.root.add(b.liteMesh);
          }
          b.liteMesh.material = mat;
          b.liteMesh.visible = true;
          b.mesh.visible = false;
        } else {
          if (b.liteMesh) b.liteMesh.visible = false;
          b.mesh.visible = true;
          b.mesh.material = mat;
        }
        continue;
      }
      b.mesh.geometry = light && b.lite ? b.lite : b.full;
      b.mesh.material = mat;
      if (b.cull) b.mesh.frustumCulled = !light;
      if (!light && b.cull) {
        b.matrices.forEach((m, i) => b.mesh.setMatrixAt(i, m));
        b.mesh.count = b.matrices.length;
        b.mesh.instanceMatrix.needsUpdate = true;
      }
      // Low hides the sea floor under the caves.
      if (!light) { b.mesh.visible = true; b.mesh.renderOrder = 0; }
    }
  }

  update(eye, time, age, camera = null) {
    this.root.visible = eye.z > -2200;
    if (!this.root.visible) return;
    this.uniforms.cheer.value = age > 0 ? Math.min(1, age * 5) * Math.max(0, 1 - age / 3) : 0;
    const hasFrustum = this.light && camera;
    if (hasFrustum) {
      camera.updateMatrixWorld();
      _frustum.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    }
    if (this.light) {
      const reach = this.reach;
      for (const b of this.batches) {
        if (b.name === 'ground') { b.mesh.visible = eye.z > -1720; b.mesh.renderOrder = 220; continue; }
        if (!b.cull) continue;
        const mesh = b.liteMesh ?? b.mesh;
        const matrices = b.liteMatrices ?? b.matrices;
        const boxes = b.liteBoxes ?? b.boxes;
        const { shown } = b;
        let n = 0, changed = false, near = Infinity;
        for (let i = 0; i < matrices.length; i++) {
          const box = boxes[i], d = box.distanceToPoint(eye);
          if (d > reach) continue;
          if (hasFrustum && !_frustum.intersectsBox(box)) continue;
          if (d < near) near = d;
          if (shown[n] !== i) {
            shown[n] = i;
            mesh.instanceMatrix.array.set(matrices[i].elements, n * 16);
            changed = true;
          }
          n++;
        }
        if (shown.length !== n) { shown.length = n; changed = true; }
        mesh.count = n;
        mesh.visible = n > 0;
        if (n) mesh.renderOrder = Math.min(200, Math.round(near * 0.25));
        if (changed && n) mesh.instanceMatrix.needsUpdate = true;
      }
    }
    const boatReach = this.light ? Math.min(this.reach, this.flat ? 280 : 400) : Infinity;
    for (const [lane, mesh] of this.traffic.entries()) {
      mesh.visible = eye.z > -1060;
      if (!mesh.visible) continue;
      const dir = lane ? -1 : 1, total = this.roads.length * 9;
      let n = 0;
      for (let i = 0; i < total; i++) {
        const ri = Math.floor(i / 9);
        if (this.light && Math.abs(this.roadPos[ri].z - eye.z) > boatReach + 40) continue;
        const road = this.roads[ri];
        const x = dir * ((i * 60 + 53 * ri + time * (lane ? 23 : 37)) % 540 - 270);
        const y = i % 3 ? 4 : (i < 18 ? 65 : 20);
        this.pose.makeRotationY(lane * Math.PI).setPosition(x, y + .58 * Math.sin(i + time * 2), dir * 5);
        this.pose.premultiply(road);
        if (this.light) {
          this.boatPos.setFromMatrixPosition(this.pose);
          if (this.boatPos.distanceTo(eye) > boatReach) continue;
          if (hasFrustum && !_frustum.intersectsSphere(_boatSphere.set(this.boatPos, 16))) continue;
        }
        mesh.setMatrixAt(n++, this.pose);
      }
      mesh.count = n;
      mesh.visible = n > 0;
      if (n) mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const b of this.batches) {
      b.full.dispose();
      b.lite?.dispose();
      b.mesh.dispose();
      b.liteMesh?.dispose();
    }
    this.material.dispose();
    for (const m of Object.values(this.liteMats ?? {})) m.dispose();
  }
}
