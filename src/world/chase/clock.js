import { Group, Matrix4, Vector3 } from 'three';
import { PALETTES } from '../../render/surfaces.js';
import { SceneryBatches } from '../batches.js';
import { COURSES } from '../courses.js';
import { matrixOf } from '../level.js';
import { prefab } from '../prefabs.js';
import { Ribbon } from '../ribbon.js';
import { grownAt } from '../waymarks/index.js';
import spots from '../waymarks/spots.js';
import { Sight, stretch } from '../maps/hourfall/build.js';
import { Decor } from '../maps/hourfall/decor.js';
import { heat } from '../maps/hourfall/heavens.js';
import { Sun, plain } from '../maps/hourfall/planets.js';
import { dial, glass, sand, veil } from '../maps/hourfall/portals.js';
import { SQUALL, native } from './plan.js';

// Hourfall as a chase shows it: the map's own decor, as much of it as shows from one stretch.
// Metres somebody strays from the line, how far things show through the haze of Low, how fast the day goes by on the map
// itself, and for how long the page waits for a picture.
const STRAY = 12, HAZE = 520, DAY = 83, PATIENCE = 4000;

// What a chase has no rules for stays at home: the hands that sweep the shaft, the second dial, the rings of sand and the
// strokes of the bell.
const rules = () => ({ course: { turnovers: COURSES[12].turnovers, hands: [], waves: [] }, dials: [], pads: [] });

// From how near and from how far a stretch sees a ball.
function spanOf({ track, stretch: { a, b } }) {
  const spots = Array.from({ length: Math.ceil((b - a) / 20) + 1 }, (_, i) => track.at(Math.min(b, a + i * 20)));
  return (center, radius) => { let near = Infinity, far = 0; for (const p of spots) { const d = p.distanceToSquared(center); near = Math.min(near, d); far = Math.max(far, d); } return [Math.max(0, Math.sqrt(near) - radius - STRAY), Math.sqrt(far) - radius + STRAY]; };
}

// The band of light that shows the way, from squall to squall. It counts its metres from where the stretch begins.
function band({ level, stretch: { a, b, open = a + SQUALL.half, shut = b - SQUALL.half } }, q) {
  const own = native(12, level.bakes), { spans, ...look } = own.course.ribbon, shown = spans.map(([from, to]) => [Math.max(from, open) - a, Math.min(to, shut) - a]).filter(([from, to]) => to > from);
  if (!shown.length) return null;
  const ribbon = new Ribbon({ course: { ribbon: { ...look, spans: shown } }, track: { length: b - a, step: own.track.step, leaps: [] }, flown: (s, out) => own.flown(s + a, out), upAt: (s) => own.upAt(s + a) });
  if (q.light) ribbon.mesh.material.defines.LIGHT = 1;
  // Light is not drawn inside a squall, so it is up before you are out of one and gone before you are in the next.
  ribbon.fly = (dt, run) => ribbon.update(dt, { s: run.s - a, state: run.state }, run.s > open - 12 && run.s < shut + 6);
  return ribbon;
}

// The signs of a stretch. Hourfall crosses over itself, so like at home one only shows, and is only solid, where it points
// the way you are going.
function* signs(place, q) {
  const { level, index, stretch, track } = place, { sight } = COURSES[12], solid = level.rowsOf(stretch).filter((row) => !row[10]), items = level.raise(index) ?? [], up = [];
  for (const [i, [name, , , x, y, z, yaw, tilt, scale]] of solid.entries()) {
    const spot = name.startsWith('way_clock') && spots[12].find(([, a, b, c]) => Math.hypot(a - x, b - y, c - z) < 0.5);
    if (!spot || spot[0] < stretch.a - 40 || spot[0] > stretch.b + sight) continue;
    const look = prefab(name), matrix = matrixOf(new Vector3(x, y, z), yaw, tilt, scale);
    up.push({ prefab: look, matrix, scale, s: spot[0], solid: items[i], item: { sphere: look.geometry.boundingSphere.clone().applyMatrix4(matrix) } });
  }
  yield;
  const batches = new SceneryBatches({ placements: [], waymarks: up, track, course: { props: [] } }, PALETTES.clock, { slow: true }), grown = new Matrix4(), size = new Vector3();
  yield* batches.filling;
  place.add({
    scene: batches.root, meshes: () => batches.used(q),
    update({ run, eye, shadow, q: now }) {
      for (const sign of up) {
        const { part, matrix, solid } = sign, share = grownAt({ sight, hidden: () => false }, sign, run.s);
        if (share === part.grown) continue;
        part.grown = share;
        part.off = !share;
        if (solid) solid.off = !share;
        const data = share < 1 ? grown.copy(matrix).scale(size.setScalar(share)).elements.slice() : matrix.elements;
        for (const drawn of [...part.items, part.light]) if (drawn) drawn.data = data;
      }
      batches.update(eye, shadow, now, now.lod < Infinity ? now.distance : 2600, now.trees);
    },
    dispose() { batches.dispose(); for (const { geometry } of batches.batches.values()) geometry.dispose(); },
  });
  yield;
}

// The brushes for phones, which build a shader when it is first used and stand still meanwhile.
export function clockBrushes() {
  const { ball, corona } = new Sun(1, [0, 0, 0]), { root } = sand(1);
  return [ball, corona, dial(1), veil(24), glass(), ...root.children].map(({ material }) => material).concat(plain(), heat(0.5));
}

export function* clock(place, q) {
  const light = Boolean(q.light), decor = new Decor(rules()), under = new Group();
  yield* decor.building(new Sight(light, { span: spanOf(place), far: light ? HAZE : Infinity, scale: stretch(q), aside: true }));
  decor.setQuality(q);
  const [, , heavens, stage] = decor.parts;
  // Glass and sand stand behind the next squall, never before it, so its clouds belong over them.
  for (const each of stage.airy) under.add(each);
  yield;
  yield Promise.race([heavens.ready, new Promise((next) => setTimeout(next, PATIENCE))]);
  let since = null;
  place.add({
    scene: decor.root, under, fx: decor.fx,
    // One picture at a time.
    *paint(renderer) { for (const texture of heavens.planets.flatMap((planet) => planet.skins)) { renderer.initTexture(texture); yield; } },
    update({ dt, time, run, eye, pipeline }) {
      // Its clocks show the hour they would show on the map when you come by there.
      since ??= run.s / DAY - run.time;
      decor.update(dt, time, Object.create(run, { time: { value: run.time + since } }), eye, pipeline);
    },
    dispose: () => decor.dispose(),
  });
  yield* signs(place, q);
  const ribbon = band(place, q);
  if (ribbon) place.add({ fx: ribbon.mesh, update: ({ dt, run }) => ribbon.fly(dt, run), dispose() { ribbon.mesh.geometry.dispose(); ribbon.mesh.material.dispose(); } });
}
