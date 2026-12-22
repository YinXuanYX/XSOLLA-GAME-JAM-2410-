// Hooked to a rival who dies, leaves or finishes, and hooked with both hands. node tests/break/tow.mjs
import { Vector3 } from 'three';
import { Racer } from '../../src/race/Racer.js';
import { level } from '../server-kit.mjs';
const DT = 1 / 120;
function run(both, cut) {
  const rival = { id: 9, position: new Vector3(0, 14, -120), velocity: new Vector3(0, 0, -30), s: 120, out: false };
  const r = new Racer(level, { rivals: [rival] });
  r.begin(); r.sinceGo = 9; r.launched = true; r.time = 5;
  r.flight.position.set(0, 14, -60); r.flight.velocity.set(0, 5, -40); r.s = 60; r.nextGate = 0;
  const input = { yaw: 0, moveX: 0, moveZ: 0, left: false, right: false, burst: false, eye: new Vector3(), aim: new Vector3() }, seen = {};
  for (let i = 0; i < 240; i++) {
    rival.position.addScaledVector(rival.velocity, DT);
    if (cut && i === 30) { rival.out = true; if (cut === 'jump') rival.position.set(400, 0, 400); }
    input.eye.copy(r.flight.position); input.aim.subVectors(rival.position, r.flight.position).normalize();
    input.left = i >= 5; input.right = both && i >= 5;
    r.step(DT, input);
    for (const e of r.drain()) { seen[e.type] = (seen[e.type] ?? 0) + 1; if (e.type === 'slingshot') seen.speed = Math.round(r.flight.speed); }
    if (i === 60) seen.held = r.flight.hooks.left.active && Boolean(r.tow.left);
  }
  return JSON.stringify({ tow: seen.tow, slingshot: seen.slingshot, speedAfter: seen.speed, stillTowingAt60: seen.held, flow: +r.bestFlow.toFixed(2), finite: Number.isFinite(r.flight.position.x) });
}
console.log('one hand  ', run(false)); console.log('both hands', run(true)); console.log('rival out ', run(false, 'out')); console.log('out+jump  ', run(false, 'jump'));
