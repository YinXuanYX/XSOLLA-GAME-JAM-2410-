import * as THREE from 'three';

const _n = new THREE.Vector3();
const _p = new THREE.Vector3();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _e = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();

/**
 * Two-bone IK. Bones hang along -Y at rest. hinge is +1 when the joint points back (elbow)
 * and -1 when it points forward (knee). All vectors are in the parent frame of the upper bone,
 * except that parentQ rotates that frame into the space the target is given in.
 */
export function solveLimb(upper, lower, root, target, pole, l1, l2, hinge, parentQ) {
  _n.subVectors(target, root);
  let d = _n.length();
  if (d < 1e-4) {
    _n.set(0, -1, 0);
    d = 1e-4;
  } else {
    _n.multiplyScalar(1 / d);
  }
  d = Math.min((l1 + l2) * 0.998, Math.max(Math.abs(l1 - l2) + 0.09, d));
  _p.copy(pole).addScaledVector(_n, -pole.dot(_n));
  if (_p.lengthSq() < 1e-6) _p.set(_n.y, -_n.x, 0.3).addScaledVector(_n, -0.3 * _n.z);
  _p.normalize();
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  _e.copy(_n).multiplyScalar(along).addScaledVector(_p, out);
  _x.crossVectors(_n, _p).multiplyScalar(-hinge).normalize();

  orient(_y.copy(_e).multiplyScalar(-1), _qa);
  orient(_y.copy(_n).multiplyScalar(-d).add(_e), _qb);
  upper.quaternion.copy(parentQ).invert().multiply(_qa);
  lower.quaternion.copy(_qa).invert().multiply(_qb);
  return _qb;
}

function orient(y, out) {
  y.normalize();
  _z.crossVectors(_x, y).normalize();
  _m.makeBasis(_x, y, _z);
  out.setFromRotationMatrix(_m);
}
