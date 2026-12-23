import { Vector3 } from 'three';
import { clamp, lerp, smoothstep } from '../../../core/noise.js';
import { KING, reaches } from './route.js';

// King Crumble's left arm as a pure function of race time. The rules ask it who gets hit and the picture asks it where
// to draw the arm, so what you see is what hits you, on every screen alike.
//
// He slaps twice every EVERY seconds: a forehand that comes in low from his left, then a backhand that goes back high.
// Before each one he pulls his hand back for WIND seconds. Angles go round his shoulder: 0 is straight ahead of him
// and positive is out to his left.
const RAD = Math.PI / 180;
export const EVERY = 5.2, WIND = 1.05, SWING = 0.95, PHASE = 0;
const HALF = EVERY / 2, OUT = 76 * RAD, IN = -62 * RAD, COCK = 13 * RAD;
export const LOW = 45, HIGH = 66;
export const SHOULDER = new Vector3(KING.x + 42, 78, KING.z + 12);
// Shoulder to elbow, elbow to wrist, wrist to the middle of the palm, and how thick the two halves of the arm are.
export const ARM = { upper: 52, fore: 44, wrist: 23, thick: 9.5, thin: 7.5 };
// Half the size of the open hand: along the fingers, across them, and through the palm.
export const HAND = { long: 25, wide: 16, deep: 5.6 };
const GRACE = 1.4;         // the player's own size and a little more
const KICK = 64, LIFT = 20;   // metres a second

// Which slap of the race this is and how far along: `wind`, `swing` or `rest`, with `k` from 0 to 1 through it.
export function slapAt(time) {
  const t = time + PHASE, index = Math.floor(t / HALF), since = t - index * HALF, back = ((index % 2) + 2) % 2 === 1;
  if (since < WIND) return { index, back, stage: 'wind', k: since / WIND };
  if (since < WIND + SWING) return { index, back, stage: 'swing', k: (since - WIND) / SWING };
  return { index, back, stage: 'rest', k: (since - WIND - SWING) / (HALF - WIND - SWING) };
}

// Slow to start, very fast through the middle, and it lands hard.
const sweep = (k) => { const e = k * k * (3 - 2 * k); return lerp(e, e * e * (3 - 2 * e), 0.12); };
const settle = (k) => 1 - (1 - k) ** 3;

function angleAt({ back, stage, k }) {
  const [from, to, way] = back ? [IN, OUT, 1] : [OUT, IN, -1];
  if (stage === 'wind') return from - way * COCK * settle(k);
  if (stage === 'swing') return lerp(from - way * COCK, to, sweep(k));
  return to + way * 7 * RAD * Math.sin(Math.min(1, k * 1.6) * Math.PI) * (1 - k);
}

export const makePose = () => ({ index: 0, back: false, stage: 'rest', k: 0, angle: 0, speed: 0, live: false, glow: 0, palm: new Vector3(), wrist: new Vector3(), elbow: new Vector3(), shoulder: SHOULDER.clone(), fingers: new Vector3(), thumb: new Vector3(), face: new Vector3() });

// Fills a pose. `fingers`, `thumb` and `face` are the axes of the hand: along the fingers, up through the thumb's side
// and out of the palm. `face` always looks the way a forehand goes, so a backhand leads with the back of the hand.
export function armAt(time, out) {
  const now = slapAt(time), { back, stage, k } = now, angle = angleAt(now);
  Object.assign(out, now);
  out.angle = angle;
  out.speed = (angleAt(slapAt(time + 0.004)) - angle) / 0.004;
  if (Math.abs(out.speed) > 40) out.speed = 0; // across the seam between two slaps
  out.live = stage === 'swing' && k > 0.08 && k < 0.94;
  out.glow = stage === 'wind' ? smoothstep(0.1, 0.9, k) : stage === 'swing' ? 1 : (1 - k) ** 2 * 0.5;
  const high = back ? smoothstep(IN, -12 * RAD, angle) : smoothstep(18 * RAD, 78 * RAD, angle), y = lerp(LOW, HIGH, high);
  // The elbow bends as he pulls back and straightens in the swing.
  const reach = stage === 'wind' ? lerp(93, 82, settle(k)) : stage === 'swing' ? lerp(82, 104, smoothstep(0, 0.34, k)) : lerp(104, 93, smoothstep(0, 1, k));
  const s = Math.sin(angle), c = Math.cos(angle);
  out.palm.set(SHOULDER.x + s * reach, y, SHOULDER.z + c * reach);
  // The hand trails a little behind the arm that throws it.
  const lag = clamp(out.speed * 0.022, -0.2, 0.2), fs = Math.sin(angle - lag), fc = Math.cos(angle - lag), drop = (y - SHOULDER.y) / reach * 0.8, len = Math.hypot(1, drop);
  out.fingers.set(fs / len, drop / len, fc / len);
  out.face.set(-fc, 0, fs);
  out.thumb.crossVectors(out.face, out.fingers).normalize();
  out.wrist.copy(out.palm).addScaledVector(out.fingers, -ARM.wrist);
  // Two bones between shoulder and wrist. The elbow hangs below the line and leads the swing.
  _d.subVectors(out.wrist, SHOULDER);
  const far = Math.min(_d.length(), ARM.upper + ARM.fore - 0.01), along = (ARM.upper ** 2 - ARM.fore ** 2 + far * far) / (2 * far), off = Math.sqrt(Math.max(0, ARM.upper ** 2 - along * along));
  _d.normalize();
  _p.set(-out.face.x * lag * 2.4, -1, -out.face.z * lag * 2.4);
  _p.addScaledVector(_d, -_p.dot(_d)).normalize();
  out.elbow.copy(SHOULDER).addScaledVector(_d, along).addScaledVector(_p, off);
  return out;
}

// How far a point is from a stretch of arm.
function gap(q, a, b) {
  _d.subVectors(b, a);
  const t = clamp(_p.subVectors(q, a).dot(_d) / _d.lengthSq(), 0, 1);
  return _p.copy(a).addScaledVector(_d, t).distanceTo(q);
}

// How far outside the hand and arm a point is, in metres. Zero or less is a touch.
export function clearOf(pose, q) {
  _o.subVectors(q, pose.palm);
  const x = Math.max(0, Math.abs(_o.dot(pose.fingers)) - HAND.long), y = Math.max(0, Math.abs(_o.dot(pose.thumb)) - HAND.wide), z = Math.max(0, Math.abs(_o.dot(pose.face)) - HAND.deep);
  return Math.min(Math.hypot(x, y, z), gap(q, pose.elbow, pose.wrist) - ARM.thin, gap(q, SHOULDER, pose.elbow) - ARM.thick) - GRACE;
}

const _d = new Vector3(), _p = new Vector3(), _o = new Vector3(), pose = makePose();

// What the race rules read. `from` and `to` bound the stretch where the arm can reach anybody, `warn` is how far off
// people hear about him.
export const SLAP = {
  from: reaches(-1955), to: reaches(-2125), warn: 270, title: 'King Crumble is awake', line: 'Over his palm. Under his backhand',
  at: slapAt,
  // Where the arm comes by, for whoever puts something up near him.
  sweep: () => Array.from({ length: 52 }, (_, i) => armAt((i / 52) * EVERY, makePose())).flatMap(({ palm, wrist, elbow, fingers }) => [palm.clone().addScaledVector(fingers, HAND.long), palm, wrist, elbow]),
  // Whether he hits somebody at `q`: null, or which way it throws them.
  blow(time, q, out) {
    armAt(time, pose);
    if (!pose.live) return null;
    const far = clearOf(pose, q);
    out.far = far;
    if (far > 0) return null;
    // Sideways, the way the hand is going where it meets you, and up.
    const a = Math.atan2(q.x - SHOULDER.x, q.z - SHOULDER.z), way = Math.sign(pose.speed);
    out.velocity.set(Math.cos(a) * way * KICK, LIFT, -Math.sin(a) * way * KICK);
    return out;
  },
};
