import * as THREE from 'three';
import { block, crease, join } from '../world/shapes.js';
import { surface } from '../render/surfaces.js';
import { setLightMaterial } from '../render/light.js';

// Left to right as the camera sees them: second, first, third.
const STEPS = [{ place: 2, x: -2.5, h: 1.15 }, { place: 1, x: 0, h: 1.75 }, { place: 3, x: 2.5, h: 0.75 }];
const SOLE = 0.95;  // a courier's centre stands this far above the soles
const _down = new THREE.Vector3(0, -1, 0), _hit = { point: new THREE.Vector3(), normal: new THREE.Vector3() };

function numeral(text) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.font = 'italic 700 118px "Barlow Condensed", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  g.fillText(text, 60, 70);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), new THREE.MeshBasicMaterial({ map, transparent: true, color: 0xffc66b }));
}

// Three steps on the last platform of a course, where the top three stand after a race.
export class Podium {
  constructor() {
    this.root = new THREE.Group();
    const stone = join(STEPS.map(({ x, h }) => block(2.4, h + 1.2, 2.4, 0.08).translate(x, (h - 1.2) / 2, 0)));
    const trim = join(STEPS.map(({ x, h }) => block(2.52, 0.12, 2.52, 0.04).translate(x, h - 0.02, 0)));
    for (const [geometry, kind] of [[crease(stone, 0.5), 'marble'], [crease(trim, 0.5), 'gold']]) {
      const mesh = new THREE.Mesh(geometry, surface(kind));
      mesh.castShadow = mesh.receiveShadow = true;
      this.root.add(mesh);
    }
    for (const { place, x, h } of STEPS) {
      const n = numeral(String(place));
      n.position.set(x, h * 0.5, 1.23);
      this.root.add(n);
    }
    this.root.visible = false;
  }

  // Finds the floor past the finish and turns to face the course.
  place(level) {
    const { track, solids, course } = level, { ahead = 84, r = 0, u = -14 } = course.podium ?? {};
    const end = track.length, forward = track.tangent(end, new THREE.Vector3()).setY(0).normalize();
    const from = track.place(end, r, u, new THREE.Vector3()).addScaledVector(forward, ahead);
    const floor = solids.raycast(from, _down, 90, _hit);
    this.root.position.copy(floor ? _hit.point : from);
    this.yaw = Math.atan2(-forward.x, -forward.z);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
  }

  setQuality(q) { this.root.traverse((o) => { if (o.isMesh) setLightMaterial(o, q); }); }

  // Where a racer stands: on their step, or in a row beside it from fourth down.
  spot(place, out) {
    const step = STEPS.find((s) => s.place === place);
    if (step) out.set(step.x, step.h + SOLE, 0);
    else out.set((place % 2 ? 1 : -1) * (4.8 + Math.floor((place - 4) / 2) * 1.5), SOLE, -0.6 - (place - 4) * 0.25);
    return this.root.localToWorld(out);
  }

  // A slow arc in front of the steps. `t` is seconds since it began.
  shoot(camera, t, solids) {
    const a = this.yaw + 0.62 * Math.cos(t * 0.24), near = 8.6 - Math.min(1.8, t * 0.25);
    _eye.set(Math.sin(a) * near, 1.5 + 1.4 * Math.exp(-t * 0.6) + 0.6, Math.cos(a) * near).add(this.root.position);
    _to.copy(this.root.position).y += 2.15;
    _ray.subVectors(_eye, _to);
    const far = _ray.length(), wall = solids.raycast(_to, _ray.multiplyScalar(1 / far), far, _hit);
    if (wall) _eye.copy(_to).addScaledVector(_ray, Math.max(4.5, wall.distance - 0.5));
    camera.position.copy(_eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(_to);
    camera.fov = camera.aspect > 1 ? 46 : 66;
    camera.updateProjectionMatrix();
  }
}

const _eye = new THREE.Vector3(), _to = new THREE.Vector3(), _ray = new THREE.Vector3();
