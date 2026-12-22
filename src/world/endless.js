import { rng } from '../core/noise.js';

const LENGTH = 14000;

// A long seeded gauntlet. Pace rises, the gaps widen, and the scenery shifts from islands to
// basalt to crystal as the light goes.
export function endlessCourse(seed = 20261) {
  const r = rng(seed);
  const path = [[0, 3, 0], [0, 10, -100]];
  let x = 0, y = 10, z = -100, heading = 0, climb = 0;
  while (-z < LENGTH) {
    heading = Math.max(-0.75, Math.min(0.75, heading + r.range(-0.5, 0.5) - x * 0.0012));
    climb = Math.max(-0.42, Math.min(0.42, climb * 0.4 + r.range(-0.34, 0.34) - (y - 24) * 0.006));
    x += Math.sin(heading) * 100;
    y = Math.max(-8, Math.min(95, y + climb * 100));
    z -= Math.cos(heading) * 100;
    path.push([x, y, z]);
  }
  const total = path.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - path[i][0], p[1] - path[i][1], p[2] - path[i][2]), 0);
  const lanterns = [], gates = [], props = [['plateau', 0, 0, -4.4], ['archway', 27, 0, -6.6, { scale: 0.92 }]];
  let side = 'left';
  for (let s = 62; s < total - 200; s += 68 + Math.min(9, s * 0.0012)) {
    lanterns.push({ s, side, sway: s > 3500 && r() < 0.35 ? 7 : 0 });
    side = side === 'left' ? 'right' : 'left';
  }
  for (let s = 250; s < total - 150; s += r.range(230, 300)) gates.push({ s, radius: 14 });
  gates.push({ s: -40, finish: true });

  const sets = [
    { solid: ['island1', 'island2', 'island4', 'island5', 'island6', 'stack1', 'stack2', 'stack3'], frame: ['arch1', 'arch3', 'archway'], deep: ['island3', 'island7'] },
    { solid: ['basalt1', 'basalt2', 'basalt3', 'basalt4', 'stack4'], frame: ['archStorm'], deep: ['basalt4', 'basalt3'] },
    { solid: ['island2', 'island4', 'stack1', 'stack4', 'crystal3', 'island6'], frame: ['arch2', 'archway'], deep: ['island7', 'stack3'] },
  ];
  let s = 90, frameAt = 380;
  while (s < total - 80) {
    const set = sets[Math.floor(s / 1800) % 3];
    if (s > frameAt) {
      const name = r.pick(set.frame);
      props.push([name, s, 0, name === 'archway' ? -20 : -21, { scale: name === 'archway' ? 1.4 : 1.1 }]);
      if (s > 3600 && r() < 0.5) props.push([r.pick(['thorns1', 'thorns2']), s + 55, r.sign() * 15, r.range(-6, 6)]);
      frameAt = s + r.range(330, 520);
    } else {
      const hand = r.sign(), name = r.pick(set.solid), tall = /stack|basalt/.test(name);
      props.push([name, s, hand * r.range(40, 58) * (tall ? 0.92 : 1.12), tall ? (name.startsWith('stack') ? r.range(4, 26) : r.range(-26, -8)) : r.range(-34, -20), { yaw: r() * 6 }]);
      if (r() < 0.45) props.push([r.pick(set.deep), s + 20, -hand * r.range(96, 130), r.range(-46, -30), { yaw: r() * 6 }]);
    }
    s += r.range(38, 58);
  }
  return { path, lanterns, gates, props, currents: [], hints: [{ s: 0, text: 'The storm is coming. Fly.' }], vistas: [] };
}
