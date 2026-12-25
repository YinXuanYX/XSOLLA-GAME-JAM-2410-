import * as THREE from 'three';
import { ATMOS, LIGHT_AIR_GLSL, SKY_GLSL } from '../../../render/atmosphere.js';
import { tiles } from '../lagoon/tiles.js';
import { rng } from '../../../core/noise.js';

const OCEAN_VERT = `
  varying vec3 world;
  void main(){
    world = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
  }`;

const OCEAN_LIGHT_FRAG = LIGHT_AIR_GLSL + `
  varying vec3 world;
  uniform sampler2D waves, lightMapSea;
  uniform vec3 uSunCol, uFogParams, uRange;
  void main(){
    vec2 p = world.xz;
    float t = uClock.x;
    vec3 ray = world - cameraPosition;
    float dist = length(ray);
    vec3 d = ray / max(dist, 0.001);
    vec2 a = texture2D(waves,p*.011 + vec2(t*.010,0.)).rg - .5;
    #ifdef FLAT
      vec3 n = normalize(vec3(a*1.4,1.).xzy);
      vec3 lace = vec3(a.x + .5);
    #else
      vec2 b = texture2D(waves,p.yx*.033 - vec2(0.,t*.018)).rg - .5;
      vec3 n = normalize(vec3(a*1.2 + b*.75,1.).xzy);
      vec3 lace = texture2D(lightMapSea,p*.016 + b*.13 - t*.009).rgb;
    #endif
    vec3 col;
    if(cameraPosition.y < 0.){
      float cosI = max(0.,dot(n,d));
      float windowLight = smoothstep(.63,.72,cosI);
      float sun = max(0.,dot(d,normalize(vec3(.3,.89,-.35)+n*.28)));
      col = mix(vec3(.004,.075,.15),vec3(.06,.65,.76),windowLight);
      col += lace.r * vec3(.09,.36,.42) + vec3(.6,1.,1.) * (pow(sun,18.) + 3.*pow(sun,120.));
      col = mix(col,lightAir(d),1.-exp(-.0045*dist));
    } else {
      vec3 r = reflect(d,n);
      float fresnel = .05+.95*pow(1.-max(0.,dot(-d,n)),4.);
      col = mix(vec3(.003,.13,.20)+vec3(.005,.18,.16)*lace.g,lightAir(r),fresnel);
      float spec = max(0.,dot(r,uSunDir));
      col += uSunCol * (.22*pow(spec,52.) + 3.*pow(spec,380.));
      col += smoothstep(.61,.95,lace.b)*vec3(.55,.83,.92);
      float haze = mix(min(.85,dist*uFogParams.x*.85),1.,smoothstep(uRange.x,uRange.y,dist));
      col = mix(col,lightAir(vec3(d.x,abs(d.y)*.45,d.z)),haze);
    }
    float cover = mix(.38,1.,smoothstep(0.,64.,abs(cameraPosition.y)));
    gl_FragColor = vec4(col, cameraPosition.y < 0. ? cover : 1.);
  }`;

// A continuous waterline. The deep side sees the window of refracted sky,
// the dry side sees the reflected sky and a trail of sun glitter.
export function ocean() {
  const { waves, light } = tiles();
  const uniforms = { ...ATMOS, waves: { value: waves }, lightMapSea: { value: light } };
  const full = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, forceSinglePass: true,
    uniforms,
    vertexShader: OCEAN_VERT,
    fragmentShader: SKY_GLSL + `
      varying vec3 world;
      uniform sampler2D waves, lightMapSea;
      void main(){
        vec2 p = world.xz;
        float t = uClock.x;
        vec3 ray = world - cameraPosition, d = normalize(ray);
        vec2 a = texture2D(waves,p*.009 + vec2(t*.009,0.)).rg - .5;
        vec2 b = texture2D(waves,p.yx*.031 - vec2(0.,t*.018)).rg - .5;
        vec2 c = texture2D(waves,p*.109 + t*.026).rg - .5;
        vec3 n = normalize(vec3(a*1.15 + b*.72 + c*.37,1.).xzy);
        vec3 lace = texture2D(lightMapSea,p*.016 + b*.13 - t*.009).rgb;
        vec3 col;
        if(cameraPosition.y < 0.){
          float cosI = max(0.,dot(n,d));
          float windowLight = smoothstep(.63,.72,cosI);
          float sun = max(0.,dot(d,normalize(vec3(.3,.89,-.35)+n*.28)));
          col = mix(vec3(.004,.075,.15),vec3(.06,.65,.76),windowLight);
          col += lace.r * vec3(.09,.36,.42) + vec3(.6,1.,1.) * (pow(sun,18.) + 3.*pow(sun,180.));
          col = mix(col,skyBase(d),1.-exp(-.0045*length(ray)));
        } else {
          vec3 r = reflect(d,n);
          float fresnel = .05+.95*pow(1.-max(0.,dot(-d,n)),4.);
          col = mix(vec3(.003,.13,.20)+vec3(.005,.18,.16)*lace.g,skyBase(r),fresnel);
          float spec = max(0.,dot(r,uSunDir));
          col += uSunCol * (.22*pow(spec,52.) + 3.*pow(spec,690.));
          col += smoothstep(.61,.95,lace.b)*vec3(.55,.83,.92);
          col = applyAir(col,cameraPosition,ray);
        }
        float cover = mix(.38,1.,smoothstep(0.,64.,abs(cameraPosition.y)));
        gl_FragColor = vec4(col, cameraPosition.y < 0. ? cover : 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(8800,8800).rotateX(-Math.PI/2), full);
  const lites = {};
  mesh.setQuality = (q) => {
    if (!q.light) { mesh.material = full; return; }
    const key = q.flat ? 'flat' : 'low';
    mesh.material = lites[key] ??= new THREE.ShaderMaterial({
      side: THREE.DoubleSide, transparent: true, forceSinglePass: true, uniforms,
      vertexShader: OCEAN_VERT, fragmentShader: OCEAN_LIGHT_FRAG,
      defines: q.flat ? { FLAT: 1 } : {},
    });
  };
  mesh.disposeMaterials = () => { full.dispose(); for (const m of Object.values(lites)) m.dispose(); };
  return mesh;
}

// Sunbeams widen and disperse as they descend. Each ribbon has a comb of
// narrow shafts inside it, fluttering independently with the swell.
export function shafts(track) {
  const random = rng(653), pos = [], uv = [];
  for (let s = 0; s < 3060; s += random.range(18, 45)) {
    if (s > 1450 && s < 2590) continue;
    const p = track.place(s, random.range(-120,120)), w = random.range(8,40);
    for (const [u,v] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]) {
      const y = -305 * v;
      pos.push(p.x + (u-.5)*w*(1+v) + (y-p.y)*.32, y, p.z - (y-p.y)*.34);
      uv.push(u,v);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  return new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    transparent:true, blending:THREE.AdditiveBlending, depthWrite:false, side:THREE.DoubleSide,
    uniforms: { ...ATMOS },
    vertexShader:`
      varying vec2 v; varying float dist;
      void main(){
        v = uv;
        dist = length(position-cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 v; varying float dist;
      uniform vec3 uClock;
      void main(){
        float x = v.x*26. + sin(uClock.x*.8 + v.y*3.);
        float k = sin(v.x*3.14159) * (.7+.2*sin(x)+.1*sin(x*3.6)) * (1.-v.y);
        k *= smoothstep(8.,60.,dist)*(1.-smoothstep(120.,410.,dist));
        gl_FragColor = vec4(.17,.8,1.,k*.17);
      }`,
  }));
}
