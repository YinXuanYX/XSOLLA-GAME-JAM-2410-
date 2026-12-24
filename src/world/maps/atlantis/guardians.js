import { CylinderGeometry, OctahedronGeometry, Quaternion, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { join } from '../../shapes.js';
import { lathe } from './architecture.js';

const oval = (x, y, z, w, h, d, roll = 0) => new SphereGeometry(1, 16, 10)
  .scale(w,h,d).rotateZ(roll).translate(x,y,z);
const fin = (x, y, z, w, h, d, roll = 0) => new OctahedronGeometry()
  .scale(w,h,d).rotateZ(roll).translate(x,y,z);
const drum = (r, top, y, h) => new CylinderGeometry(top,r,h,20).translate(0,y,0);
function limb(a, b, r, top) {
  const start = new Vector3(...a), axis = new Vector3(...b).sub(start);
  const g = new CylinderGeometry(top,r,axis.length(),12);
  const center = start.addScaledVector(axis,.5);
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0,1,0), axis.normalize());
  return g.applyQuaternion(rotation).translate(center.x,center.y,center.z);
}

// The pair shares the finish arch's frame. Local +Z faces the incoming racers.
export function guardians() {
  const layers = { statue: [], basalt: [], gold: [], glow: [] };
  for (const s of [-1,1]) {
    const body = (kind,g) => layers[kind].push(g.rotateY(-s*.3).translate(s*80,0,0));
    const stone = g => body('statue',g), gold = g => body('gold',g);
    stone(lathe([[27,-48],[27,10],[23,14],[23,18],[0,18]],32));
    for (const y of [8,15,18]) gold(drum(y === 8 ? 28 : 24,24,y,1.8));
    // Pleated mantle and segmented breastplate.
    body('basalt',lathe([[23,18],[19,32],[13,69],[15,91],[19,100],[0,103]],24).scale(1,1,.69));
    for (let i=-5;i<=5;i++) {
      const a = i*.32;
      stone(limb([21*Math.sin(a),19,14*Math.cos(a)],[12*Math.sin(a),70,8*Math.cos(a)],3.3,1.6));
    }
    for (let i=0;i<4;i++) {
      stone(drum(12+i,14+i,71+i*5,5.8).scale(1,1,.73));
      gold(drum(14+i,14+i,73+i*5,1).scale(1,1,.74));
    }
    stone(oval(0,95,0,20,13,12));
    gold(fin(0,93,12,6,12,2.6));
    body('glow',fin(0,94,14,3,7,1.5));
    gold(drum(12,10,105,4));
    // A dark recessed visor framed by swept cheek plates and a sun crown.
    body('basalt',oval(0,115,0,8,11,8));
    stone(oval(0,120,-1,9,9,9));
    gold(fin(0,118,8,1.8,10,2));
    for (const t of [-1,1]) {
      body('glow',oval(t*3.9,116,7,3,.72,1,t*.24));
      gold(oval(t*4.4,118,7,5,1.1,1.4,t*.24));
      stone(fin(t*7,112,4,3,10,4,-t*.23));
      gold(fin(t*10,125,0,2.7,13,3,-t*.44));
      stone(oval(t*17,98,0,9,9,10));
      gold(drum(9,9,96,2).translate(t*17,0,0));
    }
    for (let i=-2;i<=2;i++) gold(fin(i*4,128,3,2.5,17-3*Math.abs(i),3,-i*.2));
    // Outer hand rests beside the mantle. The inner arm lifts the trident.
    const grip = [s*44,101,18+s*1.7];
    for (const outer of [false,true]) {
      const shoulder = [s*(outer?96:64),98,outer?5:-5];
      const elbow = [s*(outer?104:51),81,6];
      const hand = outer ? [s*101,63,14] : grip;
      layers.statue.push(limb(shoulder,elbow,6,4.8), oval(...elbow,5.2,5.2,5.2), oval(...hand,5,5,5));
      layers.gold.push(limb(elbow,hand,6,3.6));
    }
    // Both shafts cross 145 m above the sea, separated in depth by one diameter.
    const fork = (kind,g) => layers[kind].push(g.rotateZ(s*Math.PI/4).translate(...grip));
    fork('gold',drum(1.8,1.8,20,142));
    fork('gold',fin(0,-51,0,3,9,3));
    for (const y of [-43,-9,9,77,82]) fork('glow',drum(2.3,2.3,y,1.8));
    for (const t of [-1,0,1]) {
      if (t) fork('gold',limb([0,85,0],[t*12,96,0],2.6,2));
      fork('gold',fin(t*12,t?103:108,0,3.8,t?13:20,2.7));
      fork('glow',fin(t*12,t?105:110,2,1.4,t?9:14,1.2));
    }
  }
  const meshes = Object.entries(layers).map(([kind,parts]) => ({ kind, geometry: join(parts) }));
  return { meshes, geometry: mergeGeometries(meshes.map(m => m.geometry)) };
}
