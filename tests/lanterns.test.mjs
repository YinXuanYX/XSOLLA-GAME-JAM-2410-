import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { Run } from '../src/game/run.js';
import { resolveQuality } from '../src/render/quality.js';
import { COURSES } from '../src/world/courses.js';
import { Lanterns } from '../src/world/lanterns.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../tools/bakes.mjs';

const level = new Level(COURSES[1], readBakes()[1]), high = resolveQuality({ quality: 'high' }), low = resolveQuality({ quality: 'low' });
const m = new Matrix4(), at = new Vector3(), swell = new Vector3(), right = new Vector3();

function scene(quality) {
  const lanterns = new Lanterns(level), run = new Run(level), camera = new PerspectiveCamera(), first = level.lanterns[0];
  camera.position.copy(first.home).add(new Vector3(0, -2, 30));
  camera.updateMatrixWorld();
  lanterns.setQuality(quality);
  const step = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) lanterns.update(1 / 60, 3, run, camera, quality); };
  step(0.5);
  return { lanterns, run, camera, step };
}

// How far to the right of the first lantern its thick side is, as the player sees it. 1 is all the way.
function thickSide({ lanterns, camera }, i = 0) {
  lanterns.frames.getMatrixAt(i, m);
  at.setFromMatrixPosition(m);
  swell.set(-1, 0, 0).applyMatrix4(m).sub(at).normalize();
  return swell.dot(right.crossVectors(at.sub(camera.position), new Vector3(0, 1, 0)).normalize());
}

test('the gold swells to the left on red and to the right on blue', () => {
  const shown = scene(high);
  level.lanterns.slice(0, shown.lanterns.frames.count).forEach((l, i) => {
    const side = thickSide(shown, i) * (l.side === 'left' ? -1 : 1);
    assert.ok(side > 0.85, `lantern ${i} is ${l.side} but shows ${side.toFixed(2)}`);
  });
});

test('a hook whips the setting round and it settles within a second', () => {
  const shown = scene(high), still = thickSide(shown);
  shown.lanterns.flare(level.lanterns[0]);
  shown.step(0.1);
  assert.ok(Math.abs(thickSide(shown) - still) > 0.3);
  shown.step(0.9);
  assert.ok(Math.abs(thickSide(shown) - still) < 0.02);
});

test('lanterns are drawn where they are hooked', () => {
  const { lanterns, run } = scene(high);
  level.lanterns.slice(0, lanterns.frames.count).forEach((l, i) => {
    lanterns.frames.getMatrixAt(i, m);
    assert.ok(at.setFromMatrixPosition(m).distanceTo(level.lanternAt(l, run.clock)) < 0.3);
  });
});

test('what a swing holds on to has a lantern of both colours in front of it, on your side', () => {
  for (const id of [12, 13]) {
    const map = new Level(COURSES[id], readBakes()[id], { props: false }), swings = map.lanterns.filter((l) => l.swing);
    assert.ok(swings.length);
    for (const l of swings) {
      const lanterns = new Lanterns(map), run = new Run(map), camera = new PerspectiveCamera(), { body, radius, end = radius } = l.swing;
      for (const s of [l.s - 60, l.s + 10, (l.s + l.to) / 2]) {
        run.s = s; run.flight.position.copy(map.track.at(s)); camera.position.copy(map.track.at(s - 6)); camera.updateMatrixWorld();
        lanterns.update(1 / 60, 3, run, camera, high);
        const i = Array.from({ length: lanterns.frames.count }, (_, k) => k).find((k) => lanterns.lamps.getX(k) === 2 && (lanterns.frames.getMatrixAt(k, m), at.setFromMatrixPosition(m).distanceTo(l.home) < radius));
        assert.notEqual(i, undefined, `map ${id}: nothing shows that the swing at ${l.s.toFixed(0)} can be hooked from ${s.toFixed(0)}`);
        lanterns.frames.getMatrixAt(i, m); at.setFromMatrixPosition(m);
        const out = at.distanceTo(l.home), side = at.sub(l.home).setY(0).normalize().dot(run.flight.position.clone().sub(l.home).setY(0).normalize());
        assert.ok(out > body + 3 && out < end - 12, `it hangs ${out.toFixed(0)} m from the middle of something ${body} m thick, you pass at ${end}`);
        assert.ok(side > 0.99, 'it hangs on the far side');
      }
    }
  }
});

test('the jewel has no gaps', () => {
  const { position, aPart } = new Lanterns(level).cores.geometry.attributes, open = new Map();
  const key = (i) => at.fromBufferAttribute(position, i).toArray().map((v) => Math.round(v * 1e4)).join();
  for (let i = 0; i < position.count; i += 3) if (aPart.getX(i) === 0) for (let k = 0; k < 3; k++) {
    const a = key(i + k), b = key(i + ((k + 1) % 3));
    if (open.has(`${b}|${a}`)) open.delete(`${b}|${a}`); else open.set(`${a}|${b}`, 1);
  }
  assert.equal(open.size, 0);
});

test('on Low every lantern on a map is drawn in four calls and stays under 1000 triangles', () => {
  const { lanterns } = scene(low), size = (g) => (g.index?.count ?? g.attributes.position.count) / 3;
  const draws = [lanterns.frames, lanterns.cores, lanterns.halos, lanterns.beam];
  let meshes = 0;
  lanterns.group.traverse((o) => { meshes += Number(Boolean(o.isMesh)); });
  assert.equal(meshes, 2, 'halos and beam are drawn with the effects');
  const each = draws.slice(0, 3).reduce((sum, { geometry }) => sum + size(geometry), 0);
  assert.ok(each < 1000, `${each} triangles`);
});
