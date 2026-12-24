import * as THREE from 'three';
import { surface } from '../render/surfaces.js';
import { dress } from './foliage.js';

// Collapse small features on distant scenery without touching the collision mesh.
export function simplify(source, spacing) {
  const variants = source.reduced ??= new Map();
  if (variants.has(spacing)) return variants.get(spacing);
  const p = source.attributes.position, cells = new Map();
  // Points on different bones stay apart, or a raised arm would drag the chest along.
  const bone = source.attributes.skinIndex;
  const remap = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = Math.round(p.getX(i) / spacing), y = Math.round(p.getY(i) / spacing), z = Math.round(p.getZ(i) / spacing);
    const b = bone ? bone.getX(i) : 0;
    // 16 bits per axis and 5 for the bone fit exactly in a JS number.
    const key = x >= -32768 && x < 32768 && y >= -32768 && y < 32768 && z >= -32768 && z < 32768 && b >= 0 && b < 32 && Number.isInteger(b)
      ? ((x + 32768) * 65536 + y + 32768) * 2097152 + (z + 32768) * 32 + b
      : `${x},${y},${z},${b}`;
    const first = cells.get(key);
    if (first === undefined) cells.set(key, i);
    remap[i] = first ?? i;
  }
  // Only the points still in use are kept, in the order they are drawn. Most of them fall away.
  const index = [], order = [], place = new Int32Array(p.count).fill(-1);
  const at = (i) => remap[source.index ? source.index.getX(i) : i];
  const keep = (i) => { if (place[i] < 0) { place[i] = order.length; order.push(i); } return place[i]; };
  for (let i = 0; i < (source.index?.count ?? p.count); i += 3) {
    const a = at(i), b = at(i + 1), c = at(i + 2);
    if (a !== b && b !== c && a !== c) index.push(keep(a), keep(b), keep(c));
  }
  const g = new THREE.BufferGeometry();
  for (const [name, { array, itemSize, normalized }] of Object.entries(source.attributes)) {
    const out = new array.constructor(order.length * itemSize);
    order.forEach((from, to) => { for (let k = 0; k < itemSize; k++) out[to * itemSize + k] = array[from * itemSize + k]; });
    g.setAttribute(name, new THREE.BufferAttribute(out, itemSize, normalized));
  }
  g.setIndex(index);
  g.boundingSphere = source.boundingSphere?.clone() ?? null;
  g.boundingBox = source.boundingBox?.clone() ?? null;
  variants.set(spacing, g);
  return g;
}

const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });

// Cells feed a compact draw per geometry. Casters occupy the front of the same buffer.
class Batch {
  constructor(geometry, material, customDepthMaterial = depth) {
    this.geometry = geometry;
    this.material = material;
    this.depth = customDepthMaterial;
    this.capacity = 0;
    this.casting = [];
    this.ordinary = [];
    this.previous = [];
  }

  build() {
    const mesh = this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.capacity);
    mesh.frustumCulled = mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = this.depth;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.onBeforeShadow = () => { mesh.count = this.casters; };
    mesh.onAfterShadow = () => { mesh.count = this.count; };
  }

  push(data, cast) {
    (cast ? this.casting : this.ordinary).push(data);
  }

  flush(root) {
    const { mesh, casting, ordinary, previous } = this;
    if (!casting.length && !ordinary.length) {
      mesh.removeFromParent();
      return;
    }
    if (!mesh.parent) root.add(mesh);
    this.casters = casting.length;
    mesh.castShadow = this.casters > 0;
    let count = 0, first = Infinity, last = 0;
    for (const list of [casting, ordinary]) {
      for (const data of list) {
        if (previous[count] !== data) {
          mesh.instanceMatrix.array.set(data, count * 16);
          previous[count] = data;
          first = Math.min(first, count);
          last = count;
        }
        count++;
      }
      list.length = 0;
    }
    mesh.count = this.count = count;
    if (first > last) return;
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(first * 16, (last - first + 1) * 16);
    mesh.instanceMatrix.needsUpdate = true;
  }
}

const vp = new THREE.Matrix4(), frustum = new THREE.Frustum();
const world = new THREE.Matrix4();

export class SceneryBatches {
  constructor(level, palette, { slow = false } = {}) {
    this.root = new THREE.Group();
    this.cells = new Map();
    this.batches = new Map();
    this.grass = new Set();
    this.filling = this.#fill(level, palette);
    if (!slow) for (const step of this.filling) void step;
  }

  // One step for each piece, for whoever builds while the game goes on.
  *#fill(level, palette) {
    for (const [i, p] of level.placements.entries()) {
      const s = level.course.props[i]?.[1] ?? level.track.project(p.position, 0, 0, level.track.length);
      this.add(p, s, palette);
      yield;
    }
    for (const w of level.waymarks) { w.part = this.add(w, w.s, palette); yield; }
    for (const batch of this.batches.values()) { batch.build(); yield; }
  }

  batch(geometry, material, count, customDepth) {
    if (!this.batches.has(geometry)) this.batches.set(geometry, new Batch(geometry, material, customDepth));
    const b = this.batches.get(geometry);
    b.capacity += count;
    return b;
  }

  // Gives back the piece as it is drawn. While it is `off` it is not.
  add({ prefab, matrix, item, scale }, s, palette) {
    if (prefab.build) return null;
    const key = Math.floor(s / 180);
    if (!this.cells.has(key)) this.cells.set(key, { bounds: new THREE.Sphere(), parts: [] });
    const cell = this.cells.get(key), bounds = item.sphere.clone();
    if (prefab.green) bounds.radius += 12 * scale;
    cell.bounds.union(bounds);
    const part = { bounds, sphere: item.sphere, items: [], near: prefab.near ?? Infinity, lod: prefab.lod ?? Infinity };
    cell.parts.push(part);
    for (const [i, { geometry, kind }] of prefab.meshes.entries()) {
      const material = surface(kind, true);
      const coarse = prefab.coarse ?? (/^(island|stack|basalt|plateau|arch\d)/.test(prefab.name) ? (kind === 'basalt' ? 1.1 : 3.2) : 0);
      const far = prefab.far || coarse ? this.batch(prefab.far?.[i] ?? simplify(geometry, coarse), material, 1) : null;
      part.items.push({ kind, full: this.batch(geometry, material, 1), far, data: matrix.elements });
    }
    // A prefab can bring one plain mesh for Low, so a whole piece costs a single small draw there.
    if (prefab.light) part.light = { batch: this.batch(prefab.light.geometry, surface(prefab.light.kind, true), 1), data: matrix.elements };
    if (!prefab.green) return part;
    const group = dress({ prefab }, palette);
    for (const mesh of [...group.children]) {
      if (mesh === group.userData.grass) {
        mesh.removeFromParent();
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(matrix);
        mesh.userData.original = mesh.geometry;
        const attr = mesh.instanceMatrix;
        if (!attr.bounds) {
          attr.bounds = new THREE.Box3();
          const root = new THREE.Vector3();
          for (let i = 0; i < attr.count; i++) attr.bounds.expandByPoint(root.fromArray(attr.array, 16 * i + 12));
        }
        part.tufts = attr.bounds.clone().applyMatrix4(matrix).expandByScalar(3 * scale + 2);
        part.grass = mesh;
        this.grass.add(mesh);
        continue;
      }
      const rocks = mesh === group.userData.rocks;
      const instances = [];
      const { source, simple } = mesh.userData;
      if (!source.boundingSphere) source.computeBoundingSphere();
      const local = source.boundingSphere.clone();
      if (simple) {
        if (!simple.boundingSphere) simple.computeBoundingSphere();
        local.union(simple.boundingSphere);
      }
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, world);
        world.premultiply(matrix);
        const bounds = local.clone().applyMatrix4(world);
        if (!rocks) bounds.radius += 1; // Wind moves the canopy in world space.
        instances.push({ bounds, data: world.elements.slice() });
      }
      const batch = (g) => this.batch(g, mesh.material, mesh.count, mesh.customDepthMaterial);
      part.items.push({ kind: rocks ? 'rocks' : 'tree', full: batch(source),
        far: rocks ? null : batch(simple), instances, total: mesh.instanceMatrix.full });
    }
    return part;
  }

  // Every mesh that `update` can pick at some distance.
  used(q) {
    const out = new Set();
    for (const { parts } of this.cells.values()) for (const { light, items, grass } of parts) {
      if (q.light && light) { out.add(light.batch.mesh); continue; }
      for (const { kind, full, far } of items) {
        if (kind === 'rocks' && q.grass < 0.5) continue;
        if (kind !== 'tree' || q.grass >= 0.5) out.add(full.mesh);
        if (far && (kind === 'tree' ? q.grass < 1 : q.lod < Infinity)) out.add(far.mesh);
      }
      if (!grass || !q.blades) continue;
      grass.geometry = q.grass < 1 ? grass.userData.simple : grass.userData.original;
      out.add(grass);
    }
    return [...out];
  }

  update(camera, shadow, q, reach, trees) {
    camera.updateMatrixWorld();
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const eye = camera.position;
    for (const grass of this.root.children) if (this.grass.has(grass)) grass.visible = false;
    for (const cell of this.cells.values()) {
      if (cell.bounds.distanceToPoint(eye) > reach) continue;
      if (!frustum.intersectsSphere(cell.bounds) && (!shadow || !shadow.intersectsSphere(cell.bounds))) continue;
      for (const part of cell.parts) {
        if (part.off) continue;
        const d = part.sphere.distanceToPoint(eye);
        // A map that draws its own far copies on Low says from where with `near`.
        if (d > reach || (q.light && d > part.near)) continue;
        const visible = frustum.intersectsSphere(part.bounds), cast = !!shadow && shadow.intersectsSphere(part.bounds);
        if (!visible && !cast) continue;
        if (q.light && part.light) {
          if (visible) part.light.batch.push(part.light.data, false);
          continue;
        }
        for (const item of part.items) {
          let batch = item.full;
          if (item.kind === 'tree' || item.kind === 'rocks') {
            const tree = item.kind === 'tree';
            if (d > (tree ? trees : Math.min(trees, 260))) continue;
            if (!tree && q.grass < 0.5) continue;
            // The extra fifth keeps a lone tree on its pillar down to Low.
            const count = Math.min(item.instances.length, Math.round(tree ? item.total * q.groves + 0.2 : item.total * q.grass));
            if (tree && q.grass < 1 && (q.grass < 0.5 || d > 85)) batch = item.far;
            const shadows = cast && q.shadow > 1024 && (q.shadow > 2048 || d < 85);
            for (let i = 0; i < count; i++) {
              const { bounds, data } = item.instances[i];
              const caster = shadows && shadow.intersectsSphere(bounds);
              if (caster || (visible && frustum.intersectsSphere(bounds))) batch.push(data, caster);
            }
          } else {
            // `lod` is for prefabs too heavy to be drawn whole from far off, or just for their shadow, on any preset.
            if (item.far && (d > Math.min(q.lod, part.lod * (q.detail ? 1.6 : 1)) || (!visible && part.lod < Infinity))) batch = item.far;
            const caster = cast && item.kind !== 'glow';
            if (visible || caster) batch.push(item.data, caster);
          }
        }
        const grass = part.grass;
        if (!grass || !visible || d >= q.blades || !frustum.intersectsBox(part.tufts)) continue;
        if (part.tufts.distanceToPoint(eye) > q.blades + 5) continue;
        grass.geometry = q.grass < 1 ? grass.userData.simple : grass.userData.original;
        const fade = Math.pow(Math.max(0, 1.12 - d / q.blades), 1.8);
        grass.count = Math.min(grass.instanceMatrix.count, Math.round(grass.userData.full * q.grass * THREE.MathUtils.clamp(fade, 0.1, 1)));
        grass.visible = true;
        if (!grass.parent) this.root.add(grass);
      }
    }
    for (let i = this.root.children.length - 1; i >= 0; i--) {
      const mesh = this.root.children[i];
      if (!mesh.visible) mesh.removeFromParent();
    }
    for (const batch of this.batches.values()) batch.flush(this.root);
  }

  dispose() {
    for (const batch of this.batches.values()) batch.mesh.dispose();
  }
}
