import { Color, DynamicDrawUsage, Frustum, Group, InstancedMesh, Matrix4, Object3D, Sphere } from 'three';
import { BERRY, COCOA, DARK, GILT, Kit, LEMON, M, MILK, MINT, MIX, PINK, V, WAFERY, gingerman } from './kit.js';
import { slapAt } from './slap.js';
import { candy } from './surfaces.js';

// The same peppermint stripes as the sticks, wrapped round a pear-shaped envelope. A cherry for a valve.
function balloon(k) {
  k.paint(M.STRIPE, MILK).lathe([[0, -13], [3, -13], [4, -10], [8, -5], [10, 0], [9.6, 4], [8, 7], [5, 9], [0, 10]], {
    sides: 40, uv: (u, along) => [u * 6, along * 0.022],
  });
  k.paint(M.GLAZE, BERRY).at(0, 10, 0, () => k.ball(1.65, { sides: 12, rows: 8 }));
  k.paint(M.WAFER, WAFERY).at(0, -21, 0, () => k.drum(2.1, 3.6, { top: 2.8, sides: 12 }));
  k.paint(M.CHOC, COCOA);
  for (const x of [-2, 2]) for (const z of [-1.6, 1.6]) k.tube([[x, -17.5, z], [x * 1.4, -11, z * 1.4]], 0.14, { straight: true, sides: 5, ends: '' });
  if (k.detail) {
    k.paint(M.GOLD, GILT).at(0, -18, 0, () => k.drum(2.95, 0.7, { rim: 0.2 }));
    k.paint(M.CREAM, MILK).at(0, -13, 0, () => k.drum(3.4, 1.4, { rim: 0.5 }));
  }
}

// The baker cut these with the same cutter as the cookies on the cake, then tipped their arms up.
function fan(k) {
  const shape = gingerman(k.detail ? 7 : 3).map(([x, y]) => [x, y + (y > 0 ? Math.max(0, Math.abs(x) - 0.35) * 0.85 : 0)]);
  k.paint(M.COOKIE, [0.72, 0.32, 0.10]).cutout(shape, 0.32, { round: k.detail ? 0.045 : 0 });
  const dot = (x, y, r) => k.at(x, y, 0.16, () => k.ball(r, { sides: 8, rows: 5 }));
  k.paint(M.CHOC, DARK);
  for (const side of [-1, 1]) dot(side * 0.13, 0.71, 0.055);
  k.paint(M.GLAZE, MINT); dot(0, 0.1, 0.11);
  if (!k.detail) return;
  k.paint(M.GLAZE, PINK); dot(0, -0.17, 0.095);
  k.paint(M.CREAM, MILK).tube([[-0.14, 0.58, 0.16], [0, 0.49, 0.16], [0.14, 0.58, 0.16]], 0.032, { sides: 5, steps: 6 });
  for (const side of [-1, 1]) {
    k.tube([[side * 0.22, -0.66, 0.16], [side * 0.35, -0.72, 0.16], [side * 0.49, -0.65, 0.16]], 0.04, { sides: 5, steps: 4 });
    k.paint(M.CREAM, MILK).at(side * 0.7, 0.47, 0.16, () => k.ball(0.09, { sides: 8, rows: 5 }));
  }
}

// Use the actual placement matrices, including the scaled houses and the court's curved rows.
function seats(level, light) {
  const people = [];
  for (const { name, matrix, yaw, scale } of level.placements) {
    const court = name === 'cd_courtStand';
    const seat = (x, y, z, size) => people.push({ at: V(x, y, z).applyMatrix4(matrix), yaw, size: size * scale, court, phase: people.length * 2.4 });
    if (court) {
      for (let row = 0; row < 3; row += light ? 2 : 1) {
        for (let x = -20; x <= 20; x += light ? 10 : 8) seat(x + (row % 2) * 2, 4.45 + 4 * row, -9 * row, 3.1 + 0.22 * row);
      }
    } else if (name === 'cd_townTerrace' || name === 'cd_townRow') {
      seat(name === 'cd_townRow' ? 10.5 : 0, 6.92, 7.25, 1.7);
    } else if (name === 'cd_castleWall') {
      for (const x of [-12.6, 0, 12.6]) seat(x, 25.6, 0, 2.9);
    }
  }
  return people;
}

const FLOATS = [
  [-120, 99, -305, 1.55], [200, 114, -492, 1.9], [-48, 128, -617, 1.28],
  [84, 91, -826, 1.6], [-213, 127, -922, 1.95], [-155, 180, -1230, 1.5],
  [145, 144, -2450, 1.7], [-184, 104, -2730, 1.55], [204, 137, -2972, 2],
  [-129, 138, -3120, 1.72], [140, 166, -3220, 1.42],
].map(([x, y, z, size], i) => ({ at: V(x, y, z), size, phase: i * 2.4, tint: [PINK, MINT, LEMON, MIX[3]][i % 4] }));

// Compact the visible copies into one draw for each kind. The shared candy material belongs to the renderer.
function batch(root, count, light, draw) {
  const k = new Kit({ q: light ? 0.4 : 1 });
  draw(k);
  const mesh = new InstancedMesh(k.geometry(), candy('candy', true), count);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  if (draw !== fan) {
    mesh.setColorAt(0, colour);
    mesh.instanceColor.setUsage(DynamicDrawUsage);
  }
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

const view = new Frustum(), proj = new Matrix4(), bounds = new Sphere(), copy = new Object3D(), colour = new Color();
function put(mesh, tint) {
  copy.updateMatrix();
  if (tint) mesh.setColorAt(mesh.count, colour.setRGB(Math.sqrt(tint[0]), Math.sqrt(tint[1]), Math.sqrt(tint[2])));
  mesh.setMatrixAt(mesh.count++, copy.matrix);
}

export class Life {
  constructor(level) {
    this.level = level;
    this.root = new Group();
    this.fx = new Group();
  }

  setQuality(q) {
    this.range = q.distance;
    const light = Boolean(q.light);
    if (light === this.light) return;
    this.dispose();
    this.light = light;
    this.people = seats(this.level, light);
    this.crowd = batch(this.root, this.people.length, light, fan);
    this.balloons = batch(this.root, FLOATS.length, light, balloon);
    if (!light) this.sprinkles = batch(this.root, FLOATS.length * 9, light, (k) => k.paint(M.GLAZE, MILK).brick(0.42, 1.8, 0.42));
  }

  update(dt, time, run, camera, pipeline) {
    view.setFromProjectionMatrix(proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const mesh of this.root.children) mesh.count = 0;
    const { stage, k, back } = slapAt(run.slaps?.length ? run.time : time);
    for (const { at, yaw, size, court, phase } of this.people) {
      if (camera.position.distanceToSquared(at) > this.range ** 2 || !view.intersectsSphere(bounds.set(at, size * 4))) continue;
      // A wave of cheers travels with each sweep, then the cookies settle back on the icing.
      const wave = court && stage === 'swing' ? Math.max(0, 1 - 4 * Math.abs(k - 0.5 - (back ? 1 : -1) * at.x / 500)) : 0;
      const beat = Math.sin(time * 5 + phase), hop = Math.max(0, beat) ** 2 * 0.32 + wave * wave * 0.84;
      copy.position.copy(at).y += size * (0.975 + hop);
      copy.rotation.set(0, yaw, 0.12 * Math.sin(time * 3.5 + phase), 'YXZ');
      copy.scale.setScalar(size);
      put(this.crowd);
    }
    for (const { at, size, phase, tint } of FLOATS) {
      if (camera.position.distanceToSquared(at) > (this.range + 100) ** 2 || !view.intersectsSphere(bounds.set(at, size * 40))) continue;
      const a = time * 0.25 + phase;
      copy.position.set(at.x + 9 * Math.sin(a), at.y + 4 * Math.sin(a * 1.6), at.z + 5 * Math.cos(a));
      copy.rotation.set(0, a * 0.22, 0.07 * Math.cos(a), 'YXZ');
      copy.scale.setScalar(size);
      put(this.balloons, tint);
      // A little shower of sweets from the basket, tumbling away and shrinking to nothing.
      if (this.light) continue;
      for (let i = 0; i < 9; i++) {
        const drop = (time * 0.38 + phase + i / 9) % 1, turn = i * 2.4 + a;
        copy.position.set(at.x + 9 * Math.sin(a - drop * 0.7) + 6 * drop * Math.cos(turn), at.y + 4 * Math.sin(a * 1.6) - size * (21 + 15 * drop), at.z + 5 * Math.cos(a) + 5 * drop * Math.sin(turn));
        copy.rotation.set(turn + drop * 8, a, turn + drop * 5);
        copy.scale.setScalar(size * Math.sin(drop * Math.PI));
        put(this.sprinkles, MIX[i % MIX.length]);
      }
    }
    for (const mesh of this.root.children) {
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose() {
    for (const mesh of this.root.children) { mesh.geometry.dispose(); mesh.dispose(); }
    this.root.clear();
    this.sprinkles = null;
    this.light = undefined;
  }
}
