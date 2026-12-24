import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ATMOS, SKY_GLSL } from '../../../render/atmosphere.js';

// Front edge, trailing edge and wing thickness sampled along half the span.
function mantle() {
  const slices = [[0,-3.1,3.9,1.03],[1.5,-3.1,3.5,.92],[2.8,-2.7,2.6,.52],
    [4,-2,2.3,.36],[6,-.9,2.2,.25],[8,.3,2.4,.16],[10,2,2.7,.1],[10.6,2.8,2.9,.03]];
  const points = [], faces = [], n = 14;
  for (const [x,front,back,h] of [...slices.slice(1).reverse().map(([x,...v]) => [-x,...v]), ...slices]) {
    const start = points.length / 3;
    for (let j = 0; j < n; j++) {
      const a = j * Math.PI * 2 / n, i = start + j, k = start + (j+1)%n;
      points.push(x, h*Math.sin(a), (back+front)/2 + (back-front)/2*Math.cos(a));
      if (start) faces.push(i-n,k-n,i, i,k-n,k);
    }
  }
  const wings = new T.BufferGeometry();
  wings.setAttribute('position', new T.Float32BufferAttribute(points,3));
  wings.setIndex(faces);
  wings.computeVertexNormals();
  const parts = [wings];
  for (const side of [-1,1]) {
    parts.push(new T.SphereGeometry(.42,10,6).scale(1,.94,4).rotateY(side*.15).translate(side*1.66,-.05,-3.28));
    parts.push(new T.SphereGeometry(.29,10,6).translate(side*2.16,.17,-2.58));
  }
  parts.push(new T.ConeGeometry(.2,9,9).rotateX(Math.PI/2).translate(0,0,7.72));
  for (const g of parts) g.deleteAttribute('uv');
  return mergeGeometries(parts);
}

export function mantas(count) {
  const material = new T.ShaderMaterial({
    uniforms: { ...ATMOS }, side: T.DoubleSide,
    vertexShader: `
      uniform vec3 uClock;
      varying vec3 local, world;
      void main() {
        local = position;
        vec3 p = position;
        float s = abs(p.x)*.094;
        float beat = uClock.x*3.7 + instanceMatrix[3].x*.03;
        p.y += 4.7*s*s*sin(beat - 2.*s - p.z*.15);
        p.x *= 1. - .09*s*abs(sin(beat - 2.*s));
        p.x += smoothstep(3.6,12.,p.z) * 1.9*sin(p.z*.48 - beat);
        world = (instanceMatrix * vec4(p,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: SKY_GLSL + `
      varying vec3 local, world;
      void main() {
        vec3 n = normalize(cross(dFdx(world),dFdy(world)));
        float x = abs(local.x), z = local.z;
        float dotMask = 1. - smoothstep(.055,.19,length(fract(vec2(x*1.3,z*1.7+x*.57))-.5));
        float stripe = 1.-smoothstep(.07,.33,abs(z+.87-.32*x));
        float tip = smoothstep(7.,10.,x) + smoothstep(6.,12.,z);
        float eye = 1.-smoothstep(.20,.32,length(vec2(x-2.16,z+2.58)));
        vec3 c = mix(vec3(.013,.085,.27),vec3(.085,.41,.6),smoothstep(.02,.6,-n.y));
        c += vec3(.42,.58,.49) * (1.-smoothstep(1.,3.,x)) * max(-n.y,0.);
        float pulse = .88 + .12*sin(uClock.x*3.2 - x*.65);
        float edge = pow(1.-clamp(abs(dot(n,normalize(world-cameraPosition))),0.,1.),2.);
        c += pulse * vec3(.08,3.9,4.7)*(tip+stripe+dotMask*.85+eye+.56*edge);
        c += pulse * vec3(.02,.72,.58) * (.36+.64*abs(sin(1.8*z-.5*x)));
        c += vec3(1.6,.53,.05)*smoothstep(2.9,3.5,-z);
        c += vec3(.12,.72,.8)*pow(1.-abs(dot(n,normalize(world-cameraPosition))),2.);
        gl_FragColor = vec4(applyAir(c,cameraPosition,world-cameraPosition),1.);
      }`,
  });
  const mesh = new T.InstancedMesh(mantle(), material, count);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const pose = new T.Matrix4(), origin = new T.Vector3(), up = new T.Vector3(0,1,0);
  mesh.updateSchool = run => {
    mesh.count = 0;
    for (const ride of run.rides ?? []) {
      if (ride.out || Math.abs(ride.s - run.s) > 340) continue;
      pose.lookAt(origin,ride.velocity,up).setPosition(ride.position);
      mesh.setMatrixAt(mesh.count++,pose);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return mesh;
}
