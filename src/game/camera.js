import { Vector3, MathUtils } from 'three';
import { CAMERA } from '../core/constants.js';
import { clamp, damp, noise3, smoothstep } from '../core/noise.js';

const _p = new Vector3(), _back = new Vector3(), _right = new Vector3();
const _hit = { point: new Vector3(), normal: new Vector3(), distance: 0, item: null };

// The field of view setting is vertical, so a tall screen opens it up to keep the sides in view.
export function fovFor(fov, aspect) {
  if (aspect >= 1) return fov;
  const wide = MathUtils.radToDeg(2 * Math.atan(Math.tan(MathUtils.degToRad(fov / 2)) / Math.sqrt(aspect)));
  return Math.max(fov, Math.min(112, wide));
}

export class ChaseCamera {
  constructor(camera) {
    this.camera = camera;
    this.settings = { sensitivity: 1, invertY: false, fov: 68, shake: 1, steady: false };
    this.yaw = 0;
    this.pitch = 0;
    this.roll = 0;
    this.up = 1;     // which way is up for the flyer, -1 in a turnover
    this.over = 0;   // how far the picture has rolled over to follow, 0 to 1. Never, for those who want it `steady`
    this.tipped = 0; // and how far the flyer has
    this.lag = new Vector3();
    this.trauma = 0;
    this.kick = 0;
    this.distance = CAMERA.DISTANCE;
    this.aim = new Vector3(0, 0, -1);
    this.eye = new Vector3();
  }

  look(dx, dy, k = CAMERA.SENSITIVITY * this.settings.sensitivity) {
    // Upside down, a hand that moves right still has to turn the picture right.
    const c = Math.cos(this.over * Math.PI), s = Math.sin(this.over * Math.PI), y = dy * (this.settings.invertY ? -1 : 1);
    this.yaw -= (dx * c + y * s) * k;
    this.pitch = clamp(this.pitch - (y * c - dx * s) * k, -CAMERA.PITCH_LIMIT, CAMERA.PITCH_LIMIT);
  }

  face(yaw, pitch = 0.12) {
    this.yaw = yaw;
    this.pitch = pitch;
    this.roll = 0;
    this.tipped = this.up < 0 ? 1 : 0;
    this.over = this.settings.steady ? 0 : this.tipped;
    this.lag.set(0, 0, 0);
  }

  shake(amount) { this.trauma = Math.min(1, this.trauma + amount * this.settings.shake); }

  update(dt, position, velocity, solids, time) {
    const { camera } = this, speed = velocity.length();
    const cp = Math.cos(this.pitch), sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    this.aim.set(-sy * cp, Math.sin(this.pitch), -cy * cp);
    _right.set(cy, 0, -sy);
    const ease = (now, goal) => (Math.abs(goal - now) < 0.002 ? goal : now + (goal - now) * damp(5.5, dt));
    this.tipped = ease(this.tipped, this.up < 0 ? 1 : 0);
    this.over = this.settings.steady ? 0 : this.tipped;
    const flip = Math.cos(this.over * Math.PI);

    // The rig trails acceleration a little, so launches push you back in your seat.
    _p.copy(velocity).multiplyScalar(-0.017).clampLength(0, 1.1);
    this.lag.lerp(_p, damp(5, dt));
    const reach = CAMERA.DISTANCE + smoothstep(20, 90, speed) * 0.7 + this.kick * 0.8;
    _p.copy(position).addScaledVector(_right, CAMERA.SHOULDER * flip);
    _p.y += CAMERA.HEIGHT * flip;
    _back.copy(this.aim).multiplyScalar(-1);
    const wall = solids.raycast(_p, _back, reach + 0.6, _hit);
    // Looking up from the ground should lift the camera over the grass, not ram it into your back.
    const floor = wall && wall.normal.y * flip > 0.55 ? wall.point.y + 0.9 * flip : null;
    const want = wall && floor === null ? Math.max(1.4, wall.distance - 0.5) : reach;
    this.distance = want < this.distance ? want : this.distance + (want - this.distance) * damp(6, dt);
    this.eye.copy(_p).addScaledVector(_back, this.distance);
    if (floor !== null) this.eye.y = Math.max(this.eye.y * flip, floor * flip) / flip;
    if (!wall) this.eye.add(this.lag);

    const lateral = velocity.dot(_right);
    this.roll += (clamp(-lateral * 0.0034, -0.16, 0.16) - this.roll) * damp(4, dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.5);
    this.kick = Math.max(0, this.kick - dt * 1.9);
    const s = this.trauma * this.trauma + smoothstep(62, 98, speed) * 0.05 * this.settings.shake;
    camera.position.copy(this.eye);
    camera.rotation.set(
      this.pitch + s * 0.055 * noise3(time * 17, 1.3, 0), this.yaw + s * 0.055 * noise3(4.1, time * 17, 0),
      this.roll * flip + this.over * Math.PI + s * 0.07 * noise3(0, 7.7, time * 15), 'YXZ');
    const fov = this.settings.fov + CAMERA.FOV_KICK * smoothstep(22, 96, speed) + this.kick * 12;
    camera.fov += (fovFor(fov, camera.aspect) - camera.fov) * damp(7, dt);
    camera.updateProjectionMatrix();
  }
}

// Cuts between flattering angles while the bot flies behind the title screen.
export class Director {
  constructor(camera) {
    this.camera = camera;
    this.shot = -1;
    this.left = 0;
    this.eye = new Vector3();
    this.target = new Vector3();
  }

  cut() { this.left = 0; }

  update(dt, position, velocity, level, s, time) {
    this.left -= dt;
    const { track, solids } = level;
    if (this.left <= 0) {
      this.shot = (this.shot + 1) % 4;
      this.left = [6.5, 4.2, 5.5, 4.5][this.shot];
      this.side = this.side === 1 ? -1 : 1;
      if (this.shot === 1 || this.shot === 3) {
        const ahead = Math.min(track.length - 5, s + 150);
        for (const [r, u] of [[24, 9], [-26, 14], [20, 22], [-18, 4], [0, 26]]) {
          track.place(ahead, r * this.side, u, this.eye);
          if (solids.nearest(this.eye, 6) === Infinity) break;
        }
      }
      this.fresh = true;
    }
    const t = track.tangent(s, _back);
    if (this.shot === 0) {
      _p.copy(position).addScaledVector(t, -13).addScaledVector(track.right(s, _right), 6.5 * this.side);
      _p.y += 4.2;
      this.eye.lerp(_p, this.fresh ? 1 : damp(5, dt));
      this.target.copy(position).addScaledVector(t, 22);
      this.camera.fov = 62;
    } else if (this.shot === 2) {
      const a = time * 0.32 * this.side;
      _p.copy(position).addScaledVector(t, 11 + Math.sin(a) * 4).addScaledVector(track.right(s, _right), 9 * this.side);
      _p.y += 1.6;
      this.eye.lerp(_p, this.fresh ? 1 : damp(6, dt));
      this.target.copy(position);
      this.camera.fov = 55;
    } else {
      this.target.copy(position).addScaledVector(velocity, 0.05);
      this.camera.fov = MathUtils.clamp(2300 / Math.max(30, this.eye.distanceTo(position)), 28, 66);
    }
    this.fresh = false;
    this.camera.position.copy(this.eye);
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
  }
}
