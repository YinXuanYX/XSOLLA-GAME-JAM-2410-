import * as T from 'three';
import { rng } from '../../../core/noise.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';

// A school shares a heading and current. Each fish banks and beats its tail
// out of phase with its neighbours, with the largest motion behind the gills.
export function shoals(track) {
  const geometry = new T.InstancedBufferGeometry();
  const points = [[1,0,0],[.17,.36,0],[.12,0,.21],[.12,-.34,0],[.12,0,-.21],
    [-.84,0,0],[-1.3,.42,0],[-1.12,0,0],[-1.3,-.4,0],[-.28,.55,0],[-.46,0,.52],[-.46,0,-.52]];
  geometry.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
  geometry.setIndex([0,1,2,0,2,3,0,3,4,0,4,1,5,2,1,5,3,2,5,4,3,5,1,4,5,6,7,5,7,8,1,9,5,2,10,5,4,11,5]);
  const random = rng(918), offsets = [], motions = [];
  for (const s of [110,315,612,805,1060,1350,2640,2770,2830,2920,2980]) {
    const side = random.sign(), center = track.place(s, side*26, s%3 ? 17 : -21);
    for (let i=0; i<52; i++) {
      const x = random.range(-24,24), width = 1 - Math.abs(x/32);
      offsets.push(center.x+x, Math.min(-11,center.y+random.range(-8,8)*width), center.z+random.range(-12,12)*width);
      motions.push(random.range(.5,1.65),random()*6.28,side,s);
    }
  }
  geometry.setAttribute('home',new T.InstancedBufferAttribute(new Float32Array(offsets),3));
  geometry.setAttribute('motion',new T.InstancedBufferAttribute(new Float32Array(motions),4));
  geometry.instanceCount = offsets.length/3;
  const mesh = new T.Mesh(geometry,new T.ShaderMaterial({
    side:T.DoubleSide, uniforms:{ ...ATMOS },
    vertexShader:`
      uniform vec3 uClock;
      attribute vec3 home;
      attribute vec4 motion;
      varying vec3 colorFish, world;
      void main(){
        float t=uClock.x, phase=t*.32+motion.w;
        vec3 center=home+vec3(24.*sin(phase),4.*sin(phase*2.+home.x*.04),13.*cos(phase));
        if(distance(center,cameraPosition)>310.) {gl_Position=vec4(2.,2.,2.,1.); return;}
        vec3 axis=normalize(vec3(24.*cos(phase),6.*cos(phase*2.+home.x*.04),-13.*sin(phase)));
        vec3 p=position;
        p.z+=sin(10.*t+motion.y+p.x*2.)*.24*max(.0,.5-p.x);
        world=center+motion.x*(axis*p.x+vec3(0.,p.y,0.)+vec3(-axis.z,0.,axis.x)*p.z);
        colorFish=mix(vec3(.55,1.,1.),vec3(.002,.07,.16),smoothstep(-.29,.12,p.y));
        if(p.x<-.8 || p.y>.35) colorFish=vec3(1.,.5,.055);
        colorFish+=vec3(.5,.92,1.)*pow(abs(sin(t*2.+motion.y)),12.);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:SKY_GLSL+`
      varying vec3 colorFish,world;
      void main(){gl_FragColor=vec4(applyAir(colorFish,cameraPosition,world-cameraPosition),1.);}`,
  }));
  mesh.frustumCulled=false;
  return mesh;
}
