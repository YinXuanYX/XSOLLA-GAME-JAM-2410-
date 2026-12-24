import { Matrix4, Ray, Sphere, Vector3, DoubleSide } from 'three';
import { MeshBVH } from 'three-mesh-bvh';

const _ray = new Ray(), _p = new Vector3(), _local = new Vector3(), _n = new Vector3();
const _hit = { point: new Vector3(), distance: 0, faceIndex: 0 };

// Static level geometry. Prefabs carry one BVH each and are placed many times by matrix. An item that is `off` is not there.
export class Solids {
  constructor() {
    this.items = [];
    this.close = [];
    this.center = new Vector3(Infinity, 0, 0);
  }

  // Courses run for kilometres, so queries only look at solids near the last place asked about.
  #near(position) {
    if (this.center.distanceToSquared(position) < SLIDE * SLIDE) return this.close;
    this.center.copy(position);
    this.close = this.items.filter((i) => i.sphere.center.distanceTo(position) < i.sphere.radius + NEAR);
    return this.close;
  }

  add(prefab, matrix) {
    const { geometry } = prefab;
    if (!prefab.bvh) {
      prefab.bvh = new MeshBVH(geometry, { maxLeafTris: 6 });
      geometry.computeBoundingSphere();
    }
    const scale = _p.setFromMatrixColumn(matrix, 0).length();
    const item = {
      prefab, scale, matrix: matrix.clone(), inverse: new Matrix4().copy(matrix).invert(),
      sphere: new Sphere().copy(geometry.boundingSphere).applyMatrix4(matrix),
      lethal: Boolean(prefab.lethal), hookable: prefab.hookable !== false,
    };
    this.items.push(item);
    this.center.x = Infinity;
    return item;
  }

  // Nearest hit along a world ray, or null. `out` must hold point and normal vectors.
  raycast(origin, direction, far, out) {
    let best = far, found = null;
    for (const item of this.#near(origin)) {
      if (item.off) continue;
      const s = item.sphere;
      const tc = _p.subVectors(s.center, origin).dot(direction);
      if (tc < -s.radius || tc - s.radius > best) continue;
      if (_p.lengthSq() - tc * tc > s.radius * s.radius) continue;
      _ray.origin.copy(origin).applyMatrix4(item.inverse);
      _ray.direction.copy(direction).transformDirection(item.inverse);
      const hit = item.prefab.bvh.raycastFirst(_ray, DoubleSide);
      if (!hit) continue;
      const d = hit.distance * item.scale;
      if (d >= best) continue;
      best = d;
      found = item;
      out.normal.copy(hit.face.normal);
    }
    if (!found) return null;
    out.distance = best;
    out.point.copy(origin).addScaledVector(direction, best);
    out.normal.transformDirection(found.matrix);
    if (out.normal.dot(direction) > 0) out.normal.negate();
    out.item = found;
    return out;
  }

  blocked(from, to, slack = 2) {
    const dir = _from.subVectors(to, from);
    const len = dir.length();
    if (len <= slack) return false;
    return this.raycast(from, dir.multiplyScalar(1 / len), len - slack, _probe) !== null;
  }

  // Pushes the sphere out of every solid it touches and reports each contact normal.
  collide(position, radius, onContact, continuing = false) {
    if (!continuing) this.touched = null;
    for (let pass = 0; pass < 3; pass++) {
      let any = false;
      for (const item of this.#near(position)) {
        if (item.off) continue;
        const reach = item.sphere.radius + radius;
        if (item.sphere.center.distanceToSquared(position) > reach * reach) continue;
        _local.copy(position).applyMatrix4(item.inverse);
        const r = radius / item.scale;
        if (!item.prefab.bvh.closestPointToPoint(_local, _hit, 0, r)) continue;
        if (_hit.distance >= r || _hit.distance < 1e-6) continue;
        _n.subVectors(_local, _hit.point).transformDirection(item.matrix);
        position.addScaledVector(_n, radius - _hit.distance * item.scale);
        if (!this.touched?.lethal) this.touched = item;
        onContact(_n, item);
        any = true;
      }
      if (!any) break;
    }
  }

  // Distance to the closest surface within `reach`, or Infinity.
  nearest(position, reach) {
    let best = reach;
    for (const item of this.#near(position)) {
      if (item.off) continue;
      const span = item.sphere.radius + best;
      if (item.sphere.center.distanceToSquared(position) > span * span) continue;
      _local.copy(position).applyMatrix4(item.inverse);
      const hit = item.prefab.bvh.closestPointToPoint(_local, _hit, 0, best / item.scale);
      if (hit && hit.distance * item.scale < best) best = hit.distance * item.scale;
    }
    return best < reach ? best : Infinity;
  }
}

// Longest query is a hook ray of about 95 m, plus how far the asker may move before a refresh.
const SLIDE = 40, NEAR = 160;
const _from = new Vector3();
const _probe = { point: new Vector3(), normal: new Vector3(), distance: 0, item: null };
