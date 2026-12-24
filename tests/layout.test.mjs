import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CONTROLS, PRESETS, SIZE, anchor, hit, normalise, orientationOf, resolve } from '../src/ui/layout.js';
import { COURSE_LIST } from '../src/world/courses.js';

const SCREENS = [[667, 320], [750, 369], [844, 340], [915, 412], [1180, 820], [360, 616], [390, 660], [390, 763], [820, 1180]];
const IDS = Object.keys(CONTROLS), BUTTONS = IDS.filter((id) => !CONTROLS[id].readout);
const edges = ({ x, y, width, height }) => ({ left: x - width / 2, right: x + width / 2, top: y - height / 2, bottom: y + height / 2 });
const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.01 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.01;
const everyPlace = (layouts, check) => ['landscape', 'portrait'].forEach((way) => IDS.forEach((id) => check(layouts[way][id], id, way)));

test('anything saved becomes a complete, valid layout', () => {
  const junk = [null, undefined, 7, 'x', [], {}, { landscape: 3 }, { landscape: { left: null, stick: 'big' } },
    { portrait: { burst: { x: NaN, y: '4', size: Infinity }, ghost: { x: 1 } } }, { landscape: { left: { x: -1e9, y: 1e9, size: 90 }, right: { size: -3 } } }];
  for (const saved of junk) {
    const layouts = normalise(saved);
    everyPlace(layouts, (place, id, way) => {
      assert.ok(Number.isFinite(place.x) && Number.isFinite(place.y), `${way} ${id}`);
      assert.ok(place.size >= SIZE.min && place.size <= SIZE.max, `${way} ${id}`);
    });
    assert.deepEqual(Object.keys(layouts.landscape).sort(), [...IDS].sort());
  }
  assert.deepEqual(normalise(null), normalise(PRESETS.standard));
});

test('valid places survive, and only optional controls can be hidden', () => {
  const saved = { landscape: { burst: { x: -120, y: -90, size: 1.4 }, stick: { x: 80, y: -80, size: 0.6, hidden: true }, left: { x: 90, y: -90, size: 1, hidden: true } } };
  const { landscape, portrait } = normalise(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(landscape.burst, saved.landscape.burst);
  assert.deepEqual(landscape.stick, saved.landscape.stick);
  assert.ok(!landscape.left.hidden);
  assert.deepEqual(portrait, normalise(null).portrait);
});

test('changing a normalised layout never changes the presets', () => {
  const before = JSON.stringify(PRESETS);
  everyPlace(normalise(null), (place) => { place.x += 50; });
  assert.equal(JSON.stringify(PRESETS), before);
});

test('a point turned into a place comes back to the same point', () => {
  for (const [w, h] of SCREENS) for (const x of [80, w / 2, w - 80]) for (const y of [70, h / 2, h - 70]) {
    const box = resolve('pause', { ...anchor(x, y, w, h), size: 1 }, w, h);
    assert.ok(Math.abs(box.x - x) < 1e-9 && Math.abs(box.y - y) < 1e-9, `${x},${y} on ${w}x${h}`);
  }
});

test('a control stays in its corner on another screen and never leaves it at any size', () => {
  const place = anchor(844 - 70, 390 - 70, 844, 390), box = resolve('right', { ...place, size: 1 }, 1180, 820);
  assert.deepEqual([box.x, box.y], [1110, 750]);
  for (const [w, h] of SCREENS) for (const id of IDS) for (const size of [SIZE.min, SIZE.max]) for (const at of [-4000, -1, 0, 1, 4000]) {
    const e = edges(resolve(id, { x: at, y: at, size }, w, h));
    assert.ok(e.left >= 0 && e.top >= 0 && e.right <= w && e.bottom <= h, `${id} ${at} on ${w}x${h}`);
  }
});

test('every preset fits every screen with nothing on top of anything else or the clock', () => {
  for (const [name, preset] of Object.entries(PRESETS)) for (const [w, h] of SCREENS) {
    const layout = preset[orientationOf(w, h)];
    const boxes = IDS.map((id) => [id, edges(resolve(id, layout[id], w, h))]);
    for (const [id, e] of boxes) {
      const { width, height } = resolve(id, layout[id], w, h), x = layout[id].x < 0 ? w + layout[id].x : layout[id].x, y = layout[id].y < 0 ? h + layout[id].y : layout[id].y;
      assert.ok(x >= width / 2 && x <= w - width / 2 && y >= height / 2 && y <= h - height / 2, `${name} ${id} leaves ${w}x${h}`);
    }
    // The clock is 260 px wide, less on the narrowest phone.
    const clock = Math.min(260, w - 110) / 2;
    boxes.push(['clock', { left: w / 2 - clock, right: w / 2 + clock, top: 0, bottom: 85 }]);
    boxes.forEach(([a, p], i) => boxes.slice(i + 1).forEach(([b, q]) => assert.ok(!overlap(p, q), `${name}: ${a} and ${b} overlap on ${w}x${h}`)));
  }
});

test('a finger gets the control under it, the nearest of two, and nothing in open space', () => {
  const layout = normalise(null).landscape, w = 750, h = 369;
  for (const id of BUTTONS) {
    const { x, y } = resolve(id, layout[id], w, h);
    assert.equal(hit(layout, w, h, x, y, 'race'), id);
  }
  assert.equal(hit(layout, w, h, w / 2, h / 2), null);
  layout.burst = { x: -68, y: -100, size: 1 };
  assert.equal(hit(layout, w, h, w - 68, h - 122), 'burst');
  assert.equal(hit(layout, w, h, w - 68, h - 40), 'right');
});

test('hidden controls and readouts let the finger through', () => {
  const layout = normalise(null).landscape, w = 750, h = 369, at = (id) => { const { x, y } = resolve(id, layout[id], w, h); return hit(layout, w, h, x, y); };
  layout.stick.hidden = true;
  assert.equal(at('stick'), null);
  assert.equal(at('flow'), null);
  assert.equal(at('speed'), null);
});

test('the item button is only there in a race', () => {
  for (const [name, preset] of Object.entries(PRESETS)) for (const [w, h] of SCREENS) {
    const layout = normalise(preset)[orientationOf(w, h)], { x, y } = resolve('item', layout.item, w, h);
    assert.equal(hit(layout, w, h, x, y, 'race'), 'item', `${name} on ${w}x${h}`);
    assert.equal(hit(layout, w, h, x, y), null, `${name} on ${w}x${h}`);
    assert.equal(hit(layout, w, h, x, y, 'watch'), null, `${name} on ${w}x${h}`);
  }
});

test('a layout saved before races existed gets the item button and keeps the rest', () => {
  const old = normalise(PRESETS.lefty);
  for (const way of ['landscape', 'portrait']) { delete old[way].item; old[way].burst.x += 9; }
  const { landscape, portrait } = normalise(JSON.parse(JSON.stringify(old)));
  assert.deepEqual([landscape.item, portrait.item], [PRESETS.standard.landscape.item, PRESETS.standard.portrait.item]);
  assert.equal(landscape.burst.x, PRESETS.lefty.landscape.burst.x + 9);
});

test('a watcher keeps only pause and emotes, and emotes stay in a race when Restart is hidden', () => {
  const layout = normalise({ landscape: { restart: { hidden: true } } }).landscape, w = 844, h = 369;
  const at = (id, mode) => { const { x, y } = resolve(id, layout[id], w, h); return hit(layout, w, h, x, y, mode); };
  assert.equal(at('left', 'watch'), null);
  assert.equal(at('pause', 'watch'), 'pause');
  assert.equal(at('restart', 'race'), 'restart');
  assert.equal(at('restart'), null);
});

test('the smallest button still takes a fingertip', () => {
  const layout = normalise({ landscape: { pause: { x: 300, y: 180, size: SIZE.min } } }).landscape;
  assert.equal(hit(layout, 750, 369, 320, 180), 'pause');
});

test('the course select holds every course in two rows', () => {
  const css = readFileSync(new URL('../src/ui/ui.css', import.meta.url), 'utf8'), n = COURSE_LIST.length;
  const [, , columns] = [...css.matchAll(/\.courses:has\(\.course:nth-child\((\d+)\)\) \{\s*grid-template-columns: repeat\((\d+),/g)].filter(([, from]) => n >= from).at(-1);
  assert.ok(n <= 2 * columns, `${n} courses need a third row, which pushes the first under the logo. Give the grid in ui.css another column`);
});
