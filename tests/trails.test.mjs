import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Vector3 } from 'three';
import { Avatar } from '../src/actors/Avatar.js';
import { Trails, WIDTH, strength } from '../src/actors/Trails.js';
import { inkAt, stopsOf } from '../src/actors/inks.js';
import { ACCENT } from '../src/actors/paint.js';
import { REACHES, TINTS, TRAILS, cleanLook } from '../src/net/looks.js';
import { COLORS, SEATS } from '../src/net/protocol.js';
import { resolveQuality } from '../src/render/quality.js';

const RIGHT = new Vector3(1, 0, 0), KINDS = TRAILS.map(({ id }) => id);
const wearing = (track, look = {}, color = 0xffa51f) => track.dress(cleanLook(look), color, color);
const seconds = (reach) => REACHES.find(({ id }) => id === reach).seconds;

// Flies a track straight ahead and returns where the boots are.
function fly(track, time, { speed = 60, fps = 60, at = new Vector3(), power = 1 } = {}) {
  const v = new Vector3(0, 0, -speed);
  for (let i = 0; i < Math.round(time * fps); i++) track.feed(1 / fps, at.addScaledVector(v, 1 / fps), RIGHT, v, power);
  return at;
}
// The points as the graphics card gets them, youngest first.
const points = (trails, track) => { trails.update(); return Array.from({ length: track.out.length / WIDTH }, (_, k) => { const [x, y, z, born, sx, sy, sz, power, path] = track.out.slice(k * WIDTH, (k + 1) * WIDTH); return { x, y, z, age: track.now - born, side: [sx, sy, sz], power, path }; }); };
const kindOf = (trails, i) => KINDS[trails.material.uniforms.uTrail.value[i].x];

test('it hangs in the air behind the racer, youngest first', () => {
  for (const id of KINDS.slice(0, -1)) {
    const trails = new Trails(), { own } = trails;
    wearing(own, { trail: id });
    const boots = fly(own, 2), list = points(trails, own);
    assert.ok(Object.values(list).every((p) => [p.x, p.y, p.z, p.age, p.power, p.path].every(Number.isFinite)), id);
    assert.ok(Math.abs(list[0].path - 120) < 1.1 && list.every((p, k) => !k || p.path <= list[k - 1].path), 'patterns go by the metres flown');
    assert.ok(Math.abs(list[0].z - boots.z) < 1e-3 && Math.abs(list[1].z - boots.z) < 1e-3, `${id} begins at the boots`);
    for (let k = 1; k < list.length; k++) assert.ok(list[k].age >= list[k - 1].age - 1e-6 && list[k].z >= list[k - 1].z - 1e-3, `${id} goes back at ${k}`);
    const far = list.findLast((p) => p.age <= 1.1).z - boots.z;
    assert.ok(far > 40 && far < 66, `${id} is ${far} m long after 1.1 s at 60 m/s`);
  }
});

test('things that float keep up with the racer for a moment', () => {
  const near = Object.fromEntries(['streaks', 'petals'].map((trail) => {
    const trails = new Trails(), { own } = trails;
    wearing(own, { trail });
    const boots = fly(own, 1);
    return [trail, points(trails, own).find((p) => p.age > 0.18).z - boots.z];
  }));
  assert.ok(near.petals < near.streaks * 0.65, JSON.stringify(near));
});

test('the longest one is all there at any frame rate', () => {
  for (const fps of [24, 30, 60, 165, 240]) for (const { id } of REACHES) {
    const trails = new Trails(), { own } = trails;
    wearing(own, { reach: id });
    fly(own, 4, { fps });
    const list = points(trails, own);
    assert.ok(list.at(-1).age >= seconds(id), `${id} at ${fps} fps ends after ${list.at(-1).age} s`);
    assert.ok(list.every((p, k) => !k || p.age - list[k - 1].age < 1 / 40 + 1.5 / fps), `no hole at ${fps} fps`);
  }
});

test('when nobody is there any more, what is left fades', () => {
  const trails = new Trails(), { own } = trails;
  fly(own, 1);
  trails.update();
  assert.ok(trails.mesh.visible && trails.mesh.geometry.instanceCount > 0);
  for (let i = 0; i < 30; i++) own.feed(1 / 60, null);
  trails.update();
  assert.ok(trails.mesh.visible, 'half a second later it still hangs there');
  for (let i = 0; i < 45; i++) own.feed(1 / 60, null);
  trails.update();
  assert.ok(!trails.mesh.visible && trails.mesh.geometry.instanceCount === 0, 'and then it costs nothing');
});

test('a respawn begins a new one, a slow frame does not', () => {
  const trails = new Trails(), { own } = trails, longest = () => { const list = points(trails, own); return Math.max(...list.slice(1).map((p, k) => Math.hypot(p.x - list[k].x, p.y - list[k].y, p.z - list[k].z))); };
  const at = fly(own, 1);
  fly(own, 0.5, { at: at.add(new Vector3(300, 20, -50)) });
  assert.ok(longest() < 3, `a line of ${longest()} m across the map`);
  const { filled } = own;
  fly(own, 0.1, { at, speed: 98, fps: 10 });
  assert.equal(own.filled, filled + 1, 'ten metres in one slow frame are only fast');
  // Falling and coming back at the same spot is a new one too.
  own.feed(1 / 60, null);
  fly(own, 1 / 60, { at });
  assert.equal(own.filled, 1);
});

test('the clock does not run on for good', () => {
  const trails = new Trails(), { own } = trails;
  fly(own, 3);
  own.cut();
  fly(own, 0.5);
  assert.ok(own.now < 0.6);
});

test('the racer wears it in the colours that were picked', () => {
  const trails = new Trails(), { data, width } = trails.ink.image, texel = (track, side, i) => [...data.slice(((track * 2 + side) * width + i) * 4, ((track * 2 + side) * width + i) * 4 + 3)];
  const same = (a, b) => a.every((c, i) => Math.abs(c - b[i]) <= 1);
  const avatar = new Avatar({ trail: trails.own }), hue = (hex, t = 0) => inkAt(stopsOf('own', hex), t);
  avatar.wear(cleanLook(), 1);
  assert.ok(same(texel(0, 0, 0), hue(ACCENT.L)) && same(texel(0, 1, 0), hue(ACCENT.R)), 'red and blue');
  avatar.wear(cleanLook({ duo: false }), 1);
  assert.ok(same(texel(0, 0, width - 1), hue(COLORS[1].hex, 1)) && same(texel(0, 1, width - 1), hue(COLORS[1].hex, 1)), 'one colour');
  avatar.setTeam(COLORS[4].hex);
  assert.ok(same(texel(0, 0, 0), hue(COLORS[4].hex)), 'the colour of a race');
  avatar.wear(cleanLook({ tint: 'sunset' }), 1);
  for (const i of [0, 20, width - 1]) assert.ok(same(texel(0, 0, i), inkAt(stopsOf('sunset'), i / (width - 1))), 'a tint of its own stays, whatever the race says');
  const others = [...data.slice(2 * width * 4, 4 * width * 4)];
  avatar.wear(cleanLook({ tint: 'gold' }), 1);
  assert.deepEqual([...data.slice(2 * width * 4, 4 * width * 4)], others, 'nobody else changes colour');
});

test('every tint has colours, and a rainbow closes', () => {
  const all = TINTS.map(({ id }) => stopsOf(id, 0x1fd68a));
  assert.equal(new Set(all.map(String)).size, TINTS.length);
  for (const stops of all) {
    assert.ok(stops.length > 1 && stops.every((hex) => Number.isInteger(hex) && hex >= 0 && hex <= 0xffffff));
    for (const t of [-1, 0, 0.37, 1, 2]) assert.ok(inkAt(stops, t).every((c) => c >= 0 && c <= 255));
  }
  assert.equal(stopsOf('rainbow').at(0), stopsOf('rainbow').at(-1), 'or a seam would run through it');
});

test('None is none for you, but a rival always leaves something to fly in', () => {
  const trails = new Trails(), [own, other] = trails.tracks;
  other.other = true;
  for (const track of [own, other]) { wearing(track, { trail: 'none' }); fly(track, 1); }
  trails.update();
  assert.deepEqual([kindOf(trails, 0), kindOf(trails, 1)], ['none', 'streaks']);
  assert.equal(trails.material.uniforms.uWho.value[1].w, 1);
});

test('all of them are one draw, as long as the last track in use', () => {
  const trails = new Trails(), each = trails.tracks[0].out.length / WIDTH;
  assert.equal(trails.tracks.length, SEATS);
  for (const [i, instances] of [[0, 1], [5, 6], [2, 6]]) {
    fly(trails.tracks[i], 0.5);
    trails.update();
    assert.equal(trails.mesh.geometry.instanceCount, instances * each);
  }
  assert.ok(trails.points.count >= SEATS * each + 3, 'the last piece can still see its neighbours');
  trails.cut();
  trails.update();
  assert.ok(!trails.mesh.visible);
});

test('the shader can draw whatever a racer picks', () => {
  const { vertexShader, fragmentShader, defines, uniforms } = new Trails().material;
  KINDS.forEach((id, i) => { for (const code of [vertexShader, fragmentShader]) assert.match(code, new RegExp(`#define ${id.toUpperCase()} ${i}\\n`)); });
  for (const id of ['streaks', 'silk', 'comet', 'blaze', 'volt', 'aurora']) assert.match(vertexShader, new RegExp(`kind == ${id.toUpperCase()}\\b`), id);
  for (const code of [vertexShader, fragmentShader]) {
    assert.doesNotMatch(code, /undefined|NaN|\[object/);
    // What three.js does not put there has to come from us.
    for (const [, name] of code.matchAll(/uniform \w+ (\w+)[\[;,]/g)) assert.ok(name in uniforms, name);
  }
  assert.equal(defines.SEATS, SEATS);
});

test('Low draws the same trails with less', () => {
  const trails = new Trails(), corners = () => trails.mesh.geometry.attributes.position.count, wanted = {};
  for (const quality of ['ultraLow', 'low', 'medium', 'high']) {
    trails.setQuality(resolveQuality({ quality }));
    const plain = quality === 'ultraLow', { defines, uniforms: { tDetail } } = trails.material;
    assert.deepEqual([defines.FLAT === 1, tDetail.value === null], [plain, plain], quality);
    wanted[quality] = corners();
  }
  assert.ok(wanted.ultraLow < wanted.low && wanted.low < wanted.medium && wanted.medium < wanted.high, JSON.stringify(wanted));
  assert.equal(trails.mesh.geometry.index.count % 3, 0);
});

test('it grows with speed, with Flow and in a burst', () => {
  assert.equal(strength(5), 0, 'a walk leaves nothing');
  assert.ok(strength(20) > 0.1 && strength(20) < strength(40));
  assert.ok(strength(60, 1) > strength(60, 0) && strength(60, 1, 1) > strength(60, 1));
  assert.ok(strength(98, 1, 1) < 2);
});

test('it starts at the boots, and a roll winds it up', () => {
  const avatar = new Avatar(), at = new Vector3(), side = new Vector3(), velocity = new Vector3(0, 0, -60), position = new Vector3(4, 50, 9);
  avatar.reset(position, 0);
  for (let i = 0; i < 60; i++) avatar.update(1 / 60, { position, velocity, yaw: 0 });
  avatar.tread(at, side);
  assert.ok(at.distanceTo(position) > 0.4 && at.distanceTo(position) < 1.3 && at.z > position.z, 'behind the body, which leans into the flight');
  assert.ok(Math.abs(side.length() - 1) < 1e-6 && side.x > 0.95);
  const turns = [];
  for (let i = 0; i < 30; i++) { avatar.update(1 / 60, { position, velocity, yaw: 0, burst: Math.max(0, 1 - i / 34) }); avatar.tread(at, side); turns.push(side.x); }
  assert.ok(Math.min(...turns) < -0.8, 'right is left halfway round');
});
