import * as THREE from 'three';
import { rng } from '../../../core/noise.js';

// A foamy shell with a denser band facing the incoming racers.
function bubbleCloud() {
  const random = rng(401), seeds = [];
  for (let i = 0; i < 1800; i++) {
    const z = i < 950 ? random.range(-1, 1) : 1 - random() ** 2 * .16;
    const r = Math.sqrt(1 - z * z), a = random() * Math.PI * 2;
    seeds.push(Math.cos(a) * r, Math.sin(a) * r, z, random());
  }
  const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(2, 2));
  g.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  g.instanceCount = seeds.length / 4;
  return g;
}

// A pressure shell with a hot equator and a thin second crest in its wake.
// The leading surface uses exactly the same time and radius as the impulse.
export class Shockwave {
  constructor(plan) {
    this.plan = plan;
    this.root = new THREE.Group();
    this.root.position.fromArray(plan.center);
    this.root.visible = false;
    this.age = { value: 0 };
    const lifetime = { value: plan.radius / plan.speed };

    const glow = (geometry, vertexShader, fragmentShader) => {
      const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        uniforms: { age: this.age, lifetime, speed: { value: plan.speed } }, vertexShader, fragmentShader,
        blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
        side: THREE.DoubleSide, forceSinglePass: true,
      }));
      mesh.frustumCulled = false;
      // On low graphics the translucent ocean shares this render pass.
      mesh.renderOrder = 1;
      this.root.add(mesh);
      return mesh;
    };

    this.front = glow(new THREE.SphereGeometry(1, 64, 38), `
      varying vec3 n, ray;
      void main(){
        n = position;
        vec4 p = modelMatrix * vec4(position,1.);
        ray = p.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`, `
      varying vec3 n, ray;
      uniform float age, lifetime;
      void main(){
        vec3 d = normalize(n);
        float rim = 1. - abs(dot(d,normalize(ray)));
        float crest = abs(d.y + .017*sin(d.x*32.+age*15.)*sin(d.z*28.));
        float foam = .6 + .4*sin(32.*d.y + 13.*d.z + 3.*sin(d.x*28.+age*9.));
        float edge = pow(rim,3.) + .23*pow(rim,1.5)*foam;
        vec3 c = vec3(.11,1.28,2.2) * edge + vec3(2.7,1.2,.32)*exp(-crest*55.);
        c += vec3(.02,.19,.28)*foam*exp(-age*6.);
        // Iridescent ripples sweep across the film, visible head-on as well as in silhouette.
        float arc = length(d.xy) * 39. + 1.1*sin(16.*d.x + age*5.) + .7*cos(13.*d.y);
        float band = arc - 12.*age;
        vec3 film = .5 + .5*cos(band + vec3(.2,2.1,3.8));
        float ripple = pow(.5+.5*cos(band),9.);
        c += (.055 + .36*ripple) * (vec3(.08,.52,.72) + .48*film) * (.55 + foam);
        gl_FragColor = vec4(c,1.-smoothstep(.77,1.,age/lifetime));
      }`);

    this.bubbles = glow(bubbleCloud(), `
      attribute vec4 seed;
      uniform float age, speed;
      varying vec2 q;
      varying float opacity;
      void main(){
        float lag = seed.w * seed.w;
        float r = speed * age * (1. - .19 * lag);
        vec3 center = seed.xyz * r;
        center.y += lag * min(12., age * 7.);
        vec4 p = modelViewMatrix * vec4(center, 1.);
        float size = (.15 + .85*fract(seed.w*57.)) * min(2.6, .16 + r*.009);
        p.xy += position.xy * size;
        q = position.xy;
        opacity = smoothstep(0., .06, age) * smoothstep(0., 5., -p.z)
          * (1.-smoothstep(80., 260., -p.z));
        gl_Position = projectionMatrix * p;
      }`, `
      varying vec2 q;
      varying float opacity;
      uniform float age, lifetime;
      void main(){
        float r = length(q);
        float rim = smoothstep(.62,.91,r) * (1.-smoothstep(.91,1.,r));
        float shine = 1. - smoothstep(.04,.27,length(q-vec2(-.37,.57)));
        vec3 c = mix(vec3(.1,.68,1.),vec3(.84,.48,1.),q.y*.5+.5);
        gl_FragColor = vec4(c*rim + vec3(1.5)*shine,opacity*(1.-smoothstep(.85,1.,age/lifetime)));
      }`);

    this.flash = glow(new THREE.PlaneGeometry(2,2), `
      varying vec2 v;
      uniform float age;
      void main(){
        v = position.xy;
        vec4 p = modelViewMatrix * vec4(0.,0.,0.,1.);
        p.xy += v * (26. + max(age,0.) * 48.);
        gl_Position = projectionMatrix * p;
      }`, `
      uniform float age;
      varying vec2 v;
      void main(){
        float r = length(v), a = atan(v.y,v.x);
        float t = max(age,0.);
        float rays = pow(abs(sin(a*9.+sin(a*17.)+t*2.)),12.);
        float core = exp(-r*8.) + rays*exp(-r*6.) + .45*exp(-abs(v.y)*87.-r*3.);
        float ring = exp(-abs(r-t*2.9)*46.);
        float power = age < 0. ? .2*smoothstep(-.24,0.,age) : 1.;
        vec3 light = vec3(7.,4.3,2.)*core + vec3(.24,2.,3.)*ring;
        gl_FragColor = vec4(light, power*exp(-t*5.)*(1.-smoothstep(.72,1.,r)));
      }`);
  }

  update(age) {
    this.root.visible = age > -.24 && age < this.plan.radius / this.plan.speed;
    if (!this.root.visible) return;
    this.age.value = age;
    this.bubbles.visible = this.front.visible = age > 0;
    this.front.scale.setScalar(Math.max(.01, age * this.plan.speed));
    this.flash.visible = age < .65;
  }
}
