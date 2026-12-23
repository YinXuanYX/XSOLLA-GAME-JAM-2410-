import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { block, crease } from '../world/shapes.js';
import { setLightMaterial } from '../render/light.js';

// Left to right as the camera sees them: second, first, third.
const STEPS = [{ place: 2, x: -2.5, h: 1.15 }, { place: 1, x: 0, h: 1.75 }, { place: 3, x: 2.5, h: 0.75 }];
const SOLE = 0.95;     // a courier's centre stands this far above the soles
const RADIUS = 9.4;
const IVORY = [0.80, 0.72, 0.60], GOLD = [1.0, 0.56, 0.17], SHADE = [0.40, 0.34, 0.30];
const _hit = { point: new THREE.Vector3(), normal: new THREE.Vector3() };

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
  return new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), new THREE.MeshBasicMaterial({ map, transparent: true, color: 0xe8a13c }));
}

const paint = (g, color) => {
  const n = g.attributes.position.count, pick = typeof color === 'function' ? color : () => color, p = g.attributes.position;
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => pick(p.getX(i), p.getY(i), p.getZ(i))).flat(), 3));
  return g;
};

// A stage of its own that floats past the finish line. Whatever the map, nothing stands in the way.
function stage() {
  const rings = [[0, 0], [6.1, 0], [6.1, 0.05], [6.35, 0.05], [6.35, 0], [8.5, 0], [8.5, 0.07], [8.9, 0.07], [8.9, 0], [RADIUS, 0], [RADIUS, -0.35], [RADIUS - 0.5, -0.5], [RADIUS - 0.5, -0.95],
    [RADIUS + 0.15, -1.05], [RADIUS + 0.15, -1.3], [RADIUS - 1.6, -1.9], [5.6, -3.4], [2.9, -5.2], [1.5, -6.6], [1.9, -7.0], [1.5, -7.4], [0, -10.4]];
  const disc = new THREE.LatheGeometry(rings.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 96);
  const parts = [paint(crease(disc, 0.35), (x, y, z) => {
    const r = Math.hypot(x, z);
    if (y > 0.03 || (y > -1.35 && y < -1.0) || y < -6.5) return GOLD;
    return y < -1.35 ? SHADE : r > 8.95 || r < 6.05 ? IVORY : IVORY.map((v) => v * 0.86);
  })];
  for (const { x, h } of STEPS) {
    parts.push(paint(crease(block(2.4, h, 2.4, 0.06).translate(x, h / 2, 0), 0.5), IVORY));
    parts.push(paint(crease(block(2.52, 0.10, 2.52, 0.03).translate(x, h - 0.10, 0), 0.5), GOLD));
  }
  return mergeGeometries(parts);
}

// Where the top three stand after a race.
export class Podium {
  constructor() {
    this.root = new THREE.Group();
    const mesh = new THREE.Mesh(stage(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.05 }));
    mesh.material.onBeforeCompile = (shader) => {
      // Gold is the only saturated colour on it, so the metal follows the paint.
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <metalnessmap_fragment>', 'float gilt = smoothstep(0.55, 0.75, (vColor.r - vColor.b) / max(vColor.r, 0.01)); float metalnessFactor = gilt;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness;');
    };
    mesh.castShadow = mesh.receiveShadow = true;
    this.root.add(mesh);
    for (const { place, x, h } of STEPS) {
      const n = numeral(String(place));
      n.position.set(x, Math.max(0.42, h * 0.5 - 0.05), 1.215);
      n.scale.setScalar(Math.min(1, h * 0.8));
      this.root.add(n);
    }
    this.root.visible = false;
  }

  // Past the finish line, facing back along the course. A map can move it with `podium: { ahead, r, u }`.
  place(level) {
    const { track, course } = level, { ahead = 46, r = 0, u = 3 } = course.podium ?? {};
    const end = track.length, forward = track.tangent(end, new THREE.Vector3()).setY(0).normalize();
    track.place(end, r, u, this.root.position).addScaledVector(forward, ahead);
    this.yaw = Math.atan2(-forward.x, -forward.z);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
  }

  setQuality(q) { this.root.traverse((o) => { if (o.isMesh) setLightMaterial(o, q); }); }

  // Where a racer stands: on their step, or on the floor in an arc behind it from fourth down.
  spot(place, out) {
    const step = STEPS.find((s) => s.place === place);
    if (step) out.set(step.x, step.h + SOLE, 0);
    else {
      const a = (place % 2 ? 1 : -1) * (0.98 - Math.floor((place - 4) / 2) * 0.24);
      out.set(Math.sin(a) * 6.9, SOLE, Math.cos(a) * -6.9 + 2.6);
    }
    return this.root.localToWorld(out);
  }

  // A slow arc in front of the steps. `t` is seconds since it began.
  shoot(camera, t, solids) {
    // On a wide screen the tables stand left and right, the left one wider: stay far enough back to read all three steps
    // between them, and aim a little left of the middle.
    const wide = camera.aspect > 1, a = this.yaw + 0.55 * Math.cos(0.5 + t * 0.22), near = wide ? 10.9 - Math.min(1.5, t * 0.25) : 9.4 - Math.min(2, t * 0.25);
    _eye.set(Math.sin(a) * near, 2.0 + 3.5 * Math.exp(-t * 0.9), Math.cos(a) * near).add(this.root.position);
    _to.copy(this.root.position).y += 1.95;
    if (wide) for (const p of [_eye, _to]) { p.x -= Math.cos(a) * 0.4; p.z += Math.sin(a) * 0.4; }
    _ray.subVectors(_eye, _to);
    const far = _ray.length(), wall = solids.raycast(_to, _ray.multiplyScalar(1 / far), far, _hit);
    if (wall) _eye.copy(_to).addScaledVector(_ray, Math.max(4.5, wall.distance - 0.5));
    camera.position.copy(_eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(_to);
    camera.fov = wide ? 46 : 66;
    camera.updateProjectionMatrix();
  }
}

const _eye = new THREE.Vector3(), _to = new THREE.Vector3(), _ray = new THREE.Vector3();
