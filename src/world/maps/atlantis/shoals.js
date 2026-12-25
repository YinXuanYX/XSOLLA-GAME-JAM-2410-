import * as T from 'three';
import { rng } from '../../../core/noise.js';
import { ATMOS, LIGHT_AIR_GLSL, SKY_GLSL } from '../../../render/atmosphere.js';

// A school shares a heading and current. Each fish banks and beats its tail
// out of phase with its neighbours, with the largest motion behind the gills.
export function shoals(track) {
  const geometry = new T.InstancedBufferGeometry();
  const points = [[1,0,0],[.17,.36,0],[.12,0,.21],[.12,-.34,0],[.12,0,-.21],
    [-.84,0,0],[-1.3,.42,0],[-1.12,0,0],[-1.3,-.4,0],[-.28,.55,0],[-.46,0,.52],[-.46,0,-.52]];
  geometry.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
  geometry.setIndex([0,1,2,0,2,3,0,3,4,0,4,1,5,2,1,5,3,2,5,4,3,5,1,4,5,6,7,5,7,8,1,9,5,2,10,5,4,11,5]);
  const random = rng(918), offsets = [], motions = [], schools = [];
  for (const s of [110,315,612,805,1060,1350,2640,2770,2830,2920,2980]) {
    const side = random.sign(), center = track.place(s, side*26, s%3 ? 17 : -21);
    schools.push({ center: center.clone(), start: offsets.length / 3, count: 52 });
    for (let i=0; i<52; i++) {
      const x = random.range(-24,24), width = 1 - Math.abs(x/32);
      offsets.push(center.x+x, Math.min(-11,center.y+random.range(-8,8)*width), center.z+random.range(-12,12)*width);
      motions.push(random.range(.5,1.65),random()*6.28,side,s);
    }
  }
  const allHome = new Float32Array(offsets), allMotion = new Float32Array(motions);
  const homeAttr = new T.InstancedBufferAttribute(new Float32Array(allHome), 3);
  const motionAttr = new T.InstancedBufferAttribute(new Float32Array(allMotion), 4);
  geometry.setAttribute('home', homeAttr);
  geometry.setAttribute('motion', motionAttr);
  geometry.instanceCount = offsets.length/3;
  const fullMat = new T.ShaderMaterial({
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
  });
  const mesh = new T.Mesh(geometry, fullMat);
  mesh.frustumCulled = false;
  let light = false, liteMat = null, lastMask = -1;
  mesh.setQuality = (q) => {
    const next = Boolean(q.light);
    if (next === light) return;
    light = next;
    lastMask = -1;
    if (light) {
      liteMat ??= new T.ShaderMaterial({
        side: T.DoubleSide, uniforms: { ...ATMOS },
        vertexShader: LIGHT_AIR_GLSL + `
          uniform vec3 uFogParams, uRange;
          attribute vec3 home;
          attribute vec4 motion;
          varying vec3 colorFish;
          void main(){
            float t=uClock.x, phase=t*.32+motion.w;
            vec3 center=home+vec3(24.*sin(phase),4.*sin(phase*2.+home.x*.04),13.*cos(phase));
            vec3 ray0=center-cameraPosition; float dist=length(ray0);
            if(dist>310.) {gl_Position=vec4(2.,2.,2.,1.); return;}
            vec3 axis=normalize(vec3(24.*cos(phase),6.*cos(phase*2.+home.x*.04),-13.*sin(phase)));
            vec3 p=position;
            p.z+=sin(10.*t+motion.y+p.x*2.)*.24*max(.0,.5-p.x);
            vec3 world=center+motion.x*(axis*p.x+vec3(0.,p.y,0.)+vec3(-axis.z,0.,axis.x)*p.z);
            vec3 c=mix(vec3(.55,1.,1.),vec3(.002,.07,.16),smoothstep(-.29,.12,p.y));
            if(p.x<-.8 || p.y>.35) c=vec3(1.,.5,.055);
            c+=vec3(.5,.92,1.)*pow(abs(sin(t*2.+motion.y)),12.);
            vec3 ray=world-cameraPosition; dist=length(ray);
            float k=uFogParams.y, a=exp(-max(cameraPosition.y-uFogParams.z,-20.)*k), rv=ray.y*k;
            float airK=clamp(a*(abs(rv)>.001?(1.-exp(-rv))/rv:1.),.05,6.);
            float f=1.-(1.-smoothstep(uRange.x,uRange.y,dist))*exp(-uFogParams.x*dist*airK*smoothstep(0.,90.,dist));
            vec3 d=ray/max(dist,.001); d.y=abs(d.y)*.45;
            colorFish=mix(c,lightAir(normalize(d)),f);
            gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
          }`,
        fragmentShader: `varying vec3 colorFish; void main(){gl_FragColor=vec4(colorFish,1.);}`,
      });
      mesh.material = liteMat;
    } else {
      homeAttr.array.set(allHome);
      motionAttr.array.set(allMotion);
      homeAttr.needsUpdate = motionAttr.needsUpdate = true;
      geometry.instanceCount = allHome.length / 3;
      mesh.material = fullMat;
    }
  };
  mesh.update = (eye) => {
    if (!light) return;
    let mask = 0;
    for (let i = 0; i < schools.length; i++) {
      if (schools[i].center.distanceTo(eye) < 370) mask |= 1 << i;
    }
    if (mask === lastMask) return;
    lastMask = mask;
    let n = 0;
    for (let i = 0; i < schools.length; i++) {
      if (!(mask & (1 << i))) continue;
      const { start, count } = schools[i];
      homeAttr.array.set(allHome.subarray(start * 3, (start + count) * 3), n * 3);
      motionAttr.array.set(allMotion.subarray(start * 4, (start + count) * 4), n * 4);
      n += count;
    }
    geometry.instanceCount = n;
    mesh.visible = n > 0;
    if (n) homeAttr.needsUpdate = motionAttr.needsUpdate = true;
  };
  mesh.disposeMaterials = () => { fullMat.dispose(); liteMat?.dispose(); };
  return mesh;
}
