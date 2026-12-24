import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { made } from '../../../core/made.js';
import { rng } from '../../../core/noise.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';
import { detailTexture } from '../../../render/textures.js';
import { palace, terrace, lathe, tier, gap } from './architecture.js';

const TAU = Math.PI * 2;
const STONE = 0, PEARL = 1, GOLD = 2, JADE = 3, HONEY = 4, AQUA = 5;
const WINDOWS = 6, SEATS = 7, PIT = 8, PENNANT = 9, SAND = 10;

// The quay faces a fortified sea gate. Chevron mouldings frame the royal seal.
function seawall(add) {
  const box = (kind, x, y, z, w, h, d) => add(kind, new T.BoxGeometry(w,h,d).translate(x,y,z));
  box(STONE, 0,0,0,620,300,16);
  for (const y of [-25,10,108,127,145]) {
    box(JADE, 0,y,-10,620,8,6);
    box(GOLD, 0,y+3,-13,620,1.4,2);
    box(AQUA, 0,y-2,-13,620,.55,2);
  }
  for (let i = -7; i <= 7; i++) {
    const x = 40*i;
    for (const side of i === -7 ? [-1,1] : [1]) {
      const px = x + side*20;
      add(PEARL, drum(4,235,10,2,8).translate(px,0,-13));
      add(GOLD, jewel(4,16).translate(px,128,-13));
      for (const y of [9,99,110]) add(GOLD, drum(4,3,y,4,8).translate(px,0,-13));
    }
    if (!i) continue;
    for (let j=-1;j<=1;j++) {
      box(JADE,x+j*7,55,-10,6,75,5);
      box(AQUA,x+j*7,55,-13,1.1,50-15*Math.abs(j),2);
    }
    add(GOLD, new T.TorusGeometry(12,1.1,6,24,Math.PI).translate(x,81,-14));
    add(HONEY,jewel(3,6).translate(x,82,-14));
  }
  for (const r of [27,31,33]) add(r===31?AQUA:GOLD,new T.TorusGeometry(r,1.05,6,64).translate(0,61,-19));
  for (const x of [-10,0,10]) {
    box(GOLD,x,x?66:58,-20,2.4,x?13:36,3);
    add(HONEY,jewel(3,6).translate(x,x?73:79,-20));
  }
  box(GOLD,0,59,-20,22,3,3);
}

function viaduct(add) {
  const rail = (kind,y,z,h,d) => add(kind,new T.BoxGeometry(540,h,d).translate(0,y,z));
  rail(STONE,-2,0,4,19);
  for (const z of [-9,9]) {
    rail(GOLD,-1,z,1,1.7);
    rail(AQUA,.2,z,.45,.62);
    for (let i=-4;i<=4;i++) {
      const x = i*60;
      add(JADE,new T.TorusGeometry(30,3.6,6,22,Math.PI).translate(x,-33,z));
      add(GOLD,new T.TorusGeometry(27,1,4,22,Math.PI).translate(x,-33,z));
      add(PEARL,drum(5,112,-59,2.7,8).translate(x+30,0,z));
      add(HONEY,jewel(1,3).translate(x+30,2,z));
    }
  }
}

// Local +X is the bow. Two fin profiles distinguish skiffs from long ferries.
function skiff(add, ferry) {
  const length = ferry ? 9 : 5;
  const hull = (x,y,z) => new T.SphereGeometry(1,12,6).scale(x,y,z);
  add(ferry ? STONE : PEARL,hull(length,1.45,2.3));
  add(JADE,hull(length*.71,1.6,1.8).translate(0,.57,0));
  add(GOLD,hull(length*1.04,.23,2.5));
  for (const side of [-1,1]) {
    add(GOLD,new T.OctahedronGeometry(1).scale(3,.38,2.6).rotateY(-side*.72).translate(-length*.56,0,side*2.8));
    add(AQUA,hull(1.3,.4,.53).translate(-length*.85,0,side*1.18));
    add(ferry?HONEY:AQUA,new T.ConeGeometry(.32,8,6).rotateZ(Math.PI/2).translate(-length*.85-4,0,side*1.18));
    for(let j=-2;j<=2;j++) add(AQUA,hull(.42,.26,.3).translate(j*length*.19,1,side*1.46));
  }
  add(HONEY,hull(1,.38,.57).translate(length*.91,.32,0));
}

function reef(add, rock) {
  add(SAND,rock.clone());
  const random = rng(271);
  for (let i=0;i<21;i++) {
    const a=i*2.4, r=random.range(4,15), x=r*Math.sin(a), z=r*Math.cos(a);
    const height=random.range(3,13);
    if (i%3) {
      for(let j=-2;j<=2;j++) {
        const h=height*random.range(.66,1.2);
        const stem = g => g.rotateZ(j*.23).rotateY(a).translate(x,-3,z);
        add(JADE,stem(drum(.5,h+3,h*.5,.95,6)));
        add(i%2?AQUA:HONEY,stem(drum(1,.75,h+1.5,1,7)));
      }
    } else {
      // Flat, layered table corals and tall sea fans.
      for(let j=0;j<4;j++) add(j%2?JADE:PEARL,drum(3.6-j*.5,.65,j*1.5,4-j*.5,9).translate(x,j-2,z));
      for(let j=-3;j<=3;j++) add(PENNANT,jewel(.94,height*.72).scale(1,1,.19)
        .translate(0,height*.6,0).rotateZ(j*.29).rotateY(a).translate(x,1,z));
    }
  }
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
function citadel(add, near) {
  add(WINDOWS, lathe(palace, near ? 36 : 12));
  add(STONE, lathe([[29,-400],[24,-176]], 12));
  add(JADE, lathe([[12.4,28],[11,34],[7,38],[2,41],[0,47]], near ? 36 : 12));
  add(GOLD, drum(3, 16, 48, 0, 8));
  add(AQUA, drum(19.1, 1.55, 8.6));
  add(GOLD, drum(14.1, 2, 26));
  add(PEARL, drum(15.5, 4, 4.1, 19.6));
  if (!near) return;
  add(AQUA, drum(13.5, 1.2, 24.2));
  add(GOLD, drum(19.6, 1.1, 6.4));
  add(GOLD, drum(19.6, 0.65, 9.8));
  add(PEARL, drum(20, 4, -23, 19.8));
  add(GOLD, drum(20.3, 0.8, -21));
  add(HONEY, jewel(1.9, 4.7).translate(0, 53, 0));
  circle(12, (a, i) => {
    const flank = (g, r) => g.translate(0, 0, r).rotateY(a);
    add(PEARL, flank(drum(1.15, 14, 17.2, 0.74, 7), 13.4));
    add(GOLD, flank(drum(1.6, 1.4, 23.4, 1.78, 7), 13.4));
    add(GOLD, flank(drum(0.64, 12, 0, 0.28, 6).rotateX(-0.46).translate(0, 33, 0), 10.2));
    add(GOLD, flank(drum(1.9, 27, -7.4, 0.86, 6).rotateX(-0.18), 17));
    add(i % 2 ? AQUA : HONEY, flank(jewel(1.8, 7).translate(0, -9, 0), 18.9));
    if (i % 2) return;
    add(PEARL, flank(drum(4, 39, -44, 3, 7), 19));
    add(GOLD, flank(drum(3, 20, -15, 0, 7), 20));
  });
}

function wheel(add, hot) {
  const lit = hot ? HONEY : AQUA;
  const ring = (f, r, t, z) => add(f, new T.TorusGeometry(r, t, 8, 72).translate(0, 0, z));
  ring(hot ? STONE : JADE, 42, 4, 0);
  ring(GOLD, 38.6, 0.86, 1.7);
  ring(GOLD, 45.6, 0.67, 1.3);
  ring(lit, 42, 0.47, 4);
  ring(GOLD, 49, 0.42, 0);
  circle(32, (a, i) => {
    const radial = (g, r, z) => g.translate(0, r, z).rotateZ(a);
    add(GOLD, radial(new T.BoxGeometry(0.74, 9.8, 5.8), 44.4, 0));
    add(lit, radial(jewel(1.21, 2.1), 42, 4.3));
    if (i % 4) return;
    add(GOLD, radial(jewel(4, i % 8 ? 10 : 15), 51.6, 0));
    add(lit, radial(jewel(2.3, 6.4), 51.6, 2.4));
  });
}

function spear(add) {
  add(GOLD, drum(5, 103, 3.5, 2, 12));
  add(STONE, drum(11, 16, -32, 7));
  for (const y of [-24, -22, 23, 25, 45]) add(HONEY, drum(4.75, 1.1, y));
  for (const x of [-12, 0, 12]) {
    const h = x ? 52 : 69.5;
    if (x) add(GOLD, drum(2.8, 21, 0, 2, 8).rotateZ(-Math.sign(x) * 0.62).translate(x / 2, 32, 0));
    add(GOLD, jewel(5.3, 18).translate(x, h - 3, 0));
    add(HONEY, jewel(2.2, 11).translate(x, h - 3, 3.5));
    add(HONEY, jewel(2.2, 11).translate(x, h - 3, -3.5));
  }
}

function coliseum(add) {
  add(STONE, terrace());
  for (const [r, y, width, rise] of [[177,-27,20,29],[203,11,27,32]]) {
    add(SEATS, tier([[r - 0.45,y],[r + width - 0.45,y + rise]], 100));
    for (const f of [0, 0.5, 1]) {
      const x = r + width * f - 1, b = y + rise * f;
      add(f === 0.5 ? GOLD : HONEY, tier([[x,b - 1],[x,b + 0.5],[x + 2,b + 0.5]], 100));
    }
  }
  for (const [r, y] of [[167,-28],[202,5],[241,54]]) {
    add(GOLD, tier([[r,y - 2],[r,y + 2],[r + 3,y + 2]], 100));
    add(HONEY, tier([[r - 0.5,y - 0.8],[r - 0.5,y + 0.8]], 100));
  }
  for (let i = 0; i <= 32; i++) {
    const a = gap + (Math.PI - 2 * gap) * i / 32;
    const at = (g, r) => g.translate(0, 0, r).rotateY(a);
    add(PEARL, at(drum(4.4, 39, -42, 2.8, 7), 168));
    add(GOLD, at(drum(2, 49, 25, 1.1, 6).rotateX(0.66), 214));
    add(GOLD, at(drum(5, 22, 55, 3, 8), 236));
    add(HONEY, at(jewel(4, i % 4 ? 10 : 22).translate(0, 67, 0), 236));
    if (i % 2) continue;
    add(PENNANT, at(new T.PlaneGeometry(10, 39, 5, 12).translate(0, 30, 0), 203));
    add(GOLD, at(new T.BoxGeometry(13, 1, 36).translate(0, 50, 0), 220));
  }
}

function dais(add) {
  add(PIT, drum(169, 40, -20, 169, 96));
  for (const r of [18, 42, 80, 146, 154]) {
    add(GOLD, new T.TorusGeometry(r, 0.6, 5, 100).rotateX(Math.PI / 2));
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
    this.material = new T.ShaderMaterial({
      uniforms: { ...ATMOS, cheer: { value: 0 }, tGrain: { value: detailTexture() } }, vertexShader, fragmentShader, side: T.DoubleSide,
    });
    const batch = (name, build, matrices) => {
      if (!matrices.length) return;
      const mesh = new T.InstancedMesh(made(`city ${name}`, () => sculpt(build)), this.material, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      this.root.add(mesh);
      return mesh;
    };
    const pieces = (name, filter = () => true) => level.placements
      .filter(p => p.name === name && filter(p)).map(p => p.matrix);
    batch('palace', add => citadel(add, true), pieces('pearlPalace'));
    batch('outer palace', add => citadel(add, false), pieces('outerPalace'));
    batch('wheel', add => wheel(add, false), pieces('tideWheel', p => p.scale === 1));
    batch('hot wheel', add => wheel(add, true), pieces('tideWheel', p => p.scale > 1));
    batch('coliseum', coliseum, pieces('pitTerrace'));
    batch('dais', dais, pieces('pitFloor'));
    batch('spear', spear, pieces('pitSpear'));
    batch('sea wall', seawall, pieces('seaWall'));
    const rock = level.placements.find(p => p.name === 'reefMesa')?.prefab.geometry;
    if (rock) batch('reef', add => reef(add,rock), pieces('reefMesa'));
    const ridge = level.placements.find(p => p.name === 'reefRidge');
    if (ridge) batch('ridge', add => add(SAND, ridge.prefab.geometry.clone()), [ridge.matrix]);
    this.roads = pieces('tideRoad');
    batch('viaduct', viaduct, this.roads);
    this.traffic = [false,true].map(ferry => {
      const mesh = batch(ferry ? 'ferry' : 'skiff', add => skiff(add,ferry),Array(this.roads.length*9).fill(new T.Matrix4()));
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled = false;
      return mesh;
    });
    this.pose = new T.Matrix4();
    batch('ground', add => add(SAND, new T.PlaneGeometry(2400, 3000).rotateX(-Math.PI / 2)),
      [new T.Matrix4().makeTranslation(0, -314, -700)]);
  }

  update(eye, time, age) {
    this.root.visible = eye.z > -2200;
    this.material.uniforms.cheer.value = age > 0 ? Math.min(1,age*5)*Math.max(0,1-age/3) : 0;
    for (const [lane,mesh] of this.traffic.entries()) {
      mesh.visible = eye.z > -1060;
      if (!mesh.visible) continue;
      const dir = lane ? -1 : 1;
      for (let i=0;i<mesh.count;i++) {
        const road = this.roads[Math.floor(i/9)];
        const x = dir * ((i*60 + 53*Math.floor(i/9) + time*(lane ? 23 : 37))%540-270);
        const y = i%3 ? 4 : (i<18?65:20);
        this.pose.makeRotationY(lane*Math.PI).setPosition(x,y+.58*Math.sin(i+time*2),dir*5);
        mesh.setMatrixAt(i,this.pose.premultiply(road));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    for (const mesh of this.root.children) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.material.dispose();
  }
}
