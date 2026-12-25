import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { rng } from '../src/core/noise.js';
import { Avatar } from '../src/actors/Avatar.js';
import { CELLS as SIZES, bodyOf } from '../src/actors/bodies.js';
import { CROWNS } from '../src/actors/crests.js';
import { createClothMaterial } from '../src/actors/materials.js';
import { PART, PARTS } from '../src/actors/paint.js';
import { LIVERIES, inRace } from '../src/actors/skins.js';
import { Trails } from '../src/actors/Trails.js';
import { CRESTS, REACHES, SCARVES, SKINS, TINTS, TRAILS, cleanLook } from '../src/net/looks.js';
import { COLORS, MOTION, SEATS, VERSION, packMotion, unpackMotion } from '../src/net/protocol.js';
import { Crowd } from '../src/race/Crowd.js';
import { Rivals } from '../src/race/Rivals.js';
import { crowdMaterial, setLightMaterial } from '../src/render/light.js';
import { resolveQuality } from '../src/render/quality.js';
import { face } from '../src/ui/face.js';
import { Hub } from '../server/Hub.js';
import { levels, table } from './server-kit.mjs';

const CELLS = [0, ...SIZES];
const OLD = { skin: 'courier', crest: 'wings', scarf: 'bands', duo: true, trail: 'streaks', tint: 'own', reach: 'medium' };
const LISTS = { skin: SKINS, crest: CRESTS, scarf: SCARVES, trail: TRAILS, tint: TINTS, reach: REACHES };
const known = (look) => Object.entries(LISTS).every(([part, list]) => list.some(({ id }) => id === look[part]));

test('every id has something to wear', () => {
  for (const { id } of SKINS) {
    const { dye, finish, wash } = LIVERIES[id];
    assert.equal(dye.length, PARTS.length * 4, id);
    assert.equal(finish.length, PARTS.length * 3, id);
    assert.ok([...dye, ...finish, wash].every(Number.isFinite), id);
  }
  assert.equal(new Set(SKINS.map(({ id, outfit }) => outfit + LIVERIES[id].dye.join())).size, SKINS.length, 'no two skins are the same');
  assert.deepEqual(Object.keys(CROWNS).sort(), CRESTS.map((c) => c.id).filter((id) => id !== 'none').sort());
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  createClothMaterial().onBeforeCompile(shader);
  // The bands are what the shader falls back on and plain is nothing at all.
  SCARVES.slice(2).forEach(({ id }, i) => assert.ok(shader.fragmentShader.includes(`uWeave == ${i + 2}`), `the cloth cannot weave ${id}`));
});

test('the first of each list is the courier of old', () => {
  assert.deepEqual(cleanLook(), OLD);
  const { dye, finish } = LIVERIES.courier;
  for (let i = 0; i < PARTS.length; i++) {
    assert.equal(dye[i * 4 + 3], 0, `${PARTS[i]} keeps its paint`);
    assert.deepEqual([...finish.slice(i * 3, i * 3 + 3)], [1, 0, 1]);
  }
  const avatar = new Avatar();
  assert.ok(!avatar.fits(OLD) && avatar.body.geometry.index.count === 0, 'nobody is there before the first wear');
  avatar.wear(cleanLook(), 0);
  assert.ok(avatar.fits(OLD));
  assert.equal(avatar.body.geometry, bodyOf({ crest: 'wings' }));
});

test('any bad look becomes a good one', () => {
  for (const raw of [null, undefined, 7, 'gilded', [], {}, { skin: {}, crest: 3, scarf: null, trail: [], tint: 0, reach: 9 }, { skin: '__proto__', crest: 'constructor', scarf: 'toString', trail: 'valueOf' }, { skin: 'a'.repeat(900), duo: 'yes' }]) {
    assert.deepEqual(cleanLook(raw), OLD, JSON.stringify(raw));
  }
  const mine = { skin: 'frost', crest: 'none', scarf: 'dots', duo: false, trail: 'volt', tint: 'rainbow', reach: 'long' };
  assert.deepEqual(cleanLook({ ...mine, extra: 1 }), mine);
});

test('every vertex has a part, whatever the crest and the detail', () => {
  for (const { id } of CRESTS) for (const cell of CELLS) {
    const { aPart, position } = bodyOf({ crest: id }, cell).attributes;
    assert.equal(aPart.count, position.count);
    assert.ok(aPart.array.every((p) => PARTS[p]), `${id} at ${cell}`);
    if (cell < 0.06) for (const side of ['left', 'right']) assert.ok(aPart.array.includes(PART[side]), `${id} at ${cell} has lost its ${side} colour`);
  }
});

test('red and blue stay on their own side', () => {
  for (const { id } of CRESTS) {
    const { aPart, position, color } = bodyOf({ crest: id }).attributes;
    let left = 0, right = 0;
    for (let i = 0; i < aPart.count; i++) {
      if (position.getY(i) < 1.83) continue;   // the crest, above the helmet
      if (aPart.getX(i) === PART.left) { left++; assert.ok(position.getX(i) < 0.002 && color.getX(i) > color.getZ(i), id); }
      if (aPart.getX(i) === PART.right) { right++; assert.ok(position.getX(i) > -0.002 && color.getZ(i) > color.getX(i), id); }
    }
    if (!['wings', 'none'].includes(id)) assert.ok(left > 20 && right > 20, `${id} does not say left and right`);
  }
});

test('a crest comes after the body, which stays as it was', () => {
  for (const cell of CELLS) {
    const bare = bodyOf({ crest: 'none' }, cell), at = ({ attributes: { position: p }, index }, k) => [0, 1, 2].map((c) => p.array[index.array[k] * 3 + c]).join();
    for (const { id } of CRESTS) {
      const whole = bodyOf({ crest: id }, cell);
      for (let k = 0; k < bare.index.count; k++) if (at(whole, k) !== at(bare, k)) assert.fail(`${id} at ${cell} moves the body`);
      if (id !== 'none' && cell < 0.06) assert.ok(whole.index.count > bare.index.count, `${id} is gone at ${cell}`);
    }
  }
});

test('a courier wears the look, a race paints over it, and the look comes back', () => {
  const avatar = new Avatar(), body = avatar.bodyMaterial.userData.uniforms, cloth = avatar.clothMaterial.userData.uniforms, hue = () => [...body.uTeam.value].map((v) => Number(v.toFixed(3)));
  const paint = (hex) => [...new THREE.Color(hex).toArray(), 1].map((v) => Number(v.toFixed(3)));
  avatar.wear(cleanLook({ skin: 'gilded', crest: 'horns', scarf: 'flame' }), 2);
  assert.equal(avatar.body.geometry, bodyOf({ crest: 'horns' }));
  assert.equal(body.uDye.value, LIVERIES.gilded.dye);
  assert.equal(SCARVES[cloth.uWeave.value].id, 'flame');
  assert.deepEqual(hue(), [0, 0, 0, 0], 'red and blue');
  avatar.wear(cleanLook({ skin: 'gilded', duo: false }), 2);
  assert.deepEqual(hue(), paint(COLORS[2].hex));
  assert.deepEqual([...cloth.uTeam.value], [...body.uTeam.value]);
  assert.equal(body.uWash.value, 0, 'only a race washes the pale cloth');
  avatar.setTeam(COLORS[5].hex);
  assert.deepEqual(hue(), paint(COLORS[5].hex));
  assert.equal(body.uWash.value, LIVERIES.gilded.wash);
  avatar.wear(cleanLook({ skin: 'frost' }), 1);
  assert.deepEqual(hue(), paint(COLORS[5].hex), 'a new look does not take the race colour off');
  avatar.setTeam(null);
  assert.deepEqual(hue(), [0, 0, 0, 0]);
  assert.equal(body.uWash.value, 0);
});

const nothing = { spray() {}, ring() {} };
const all = CRESTS.map(({ id }, i) => ({ id: i + 1, color: i % COLORS.length, racing: true, look: { skin: SKINS[i + 1].id, crest: id, scarf: SCARVES[i % SCARVES.length].id } }));
// As many as a race has rivals, so that every crest is in one of the fields.
const fields = Array.from({ length: Math.ceil(all.length / (SEATS - 1)) }, (_, i) => all.slice(i * (SEATS - 1), (i + 1) * (SEATS - 1)));

for (const [n, field] of fields.entries()) test(`whatever shape a rival takes in flight was there when the race loaded, field ${n + 1}`, () => {
  const scene = new THREE.Scene(), rivals = new Rivals({ scene, fx: scene, trails: new Trails(), effects: nothing }), camera = new THREE.PerspectiveCamera();
  rivals.setQuality(resolveQuality({ quality: 'high' }));
  rivals.seat(field, 0);
  const ready = new Set(rivals.shapes.children.map((m) => m.geometry)), worn = new Set();
  let clock = 0;
  for (const far of [6, 20, 60, 200]) for (let n = 0; n < 3; n++) {
    clock += 50;
    const at = { x: 0, y: 0, z: -far };
    rivals.push(unpackMotion(packMotion(MOTION.down, field.map(({ id }) => ({ id, t: clock, flags: 0, position: at, velocity: { x: 0, y: 0, z: 0 }, yaw: 0, s: 0, flow: 0, left: at, right: at }))), MOTION.down), clock);
    rivals.move(0.05, clock);
    rivals.draw(0.05, camera);
    for (const { body } of rivals.list) worn.add(body.avatar.body.geometry);
  }
  assert.equal(worn.size, field.length * 4, 'each look at four distances');
  for (const shape of worn) assert.ok(ready.has(shape));
});

for (const quality of ['high', 'low']) test(`a rival shows the wrist vapour they wear and no other, on ${quality}`, () => {
  const fx = new THREE.Group(), rivals = new Rivals({ scene: new THREE.Scene(), fx, trails: new Trails(), effects: nothing }), camera = new THREE.PerspectiveCamera(), rest = fx.children.length;
  const field = ['neon', undefined, 'stardust'].map((vapour, i) => ({ id: i + 1, color: i, racing: true, look: { ...cleanLook({ vapour }) } })), lines = () => rivals.list.map((r) => r.body.avatar.vapour?.mesh ?? null);
  rivals.setQuality(resolveQuality({ quality }));
  rivals.seat(field, 0);
  assert.deepEqual(lines().map((m) => m?.parent === fx), [true, false, true]);
  assert.equal(lines()[1], null, 'vapour is only for oneself');
  // They fly past at 70 m/s, `far` metres away.
  let clock = 0;
  const fly = (far, steps = 40) => {
    for (let n = 0; n < steps; n++) {
      clock += 25;
      const at = { x: clock * 0.07, y: 0, z: -far }, eye = camera.position.set(at.x, 0, 0);
      rivals.push(unpackMotion(packMotion(MOTION.down, field.map(({ id }) => ({ id, t: clock, flags: 0, position: { ...at, z: at.z - id * 2 }, velocity: { x: 70, y: 0, z: 0 }, yaw: 0, s: 0, flow: 0, left: at, right: at }))), MOTION.down), clock);
      rivals.move(0.025, clock);
      rivals.draw(0.025, camera);
      assert.ok(eye);
    }
  };
  fly(20);
  assert.deepEqual(lines().map((m) => m?.visible ?? null), [true, null, true]);
  for (const r of [rivals.list[0], rivals.list[2]]) {
    const { avatar } = r.body, { array } = avatar.vapour.position, head = new THREE.Vector3().fromArray(array);
    assert.ok(head.distanceTo(avatar.object3D.position) < 1.6, 'it begins at the hand, also on a frame without a new pose');
    assert.ok(array.every(Number.isFinite) && Math.abs(array[21 * 6] - array[0]) > 8, 'and hangs in the air behind it');
  }
  fly(200);
  assert.deepEqual(lines().map((m) => m?.visible ?? null), [false, null, false], 'far away nobody would see it');
  // The next race: the bodies are the same, who wears them is not.
  rivals.seat(field.map((p) => ({ ...p, look: cleanLook() })), 0);
  assert.deepEqual([lines(), fx.children.length], [[null, null, null], rest]);
});

for (const [n, field] of fields.entries()) test(`rivals on Low share one mesh that has everyone's crest and knows whose is whose, field ${n + 1}`, () => {
  const avatars = field.map(({ look, color }) => { const a = new Avatar({ rival: true }); a.setQuality(resolveQuality({ quality: 'low' })); a.wear(cleanLook(look), color); a.setTeam(COLORS[color].hex); return a; });
  const crowd = new Crowd(avatars, false);
  avatars.forEach((a, i) => crowd.dress(i, a));
  assert.equal(new Set(crowd.worn.slice(0, field.length)).size, field.length);
  for (const { mesh: { geometry: { attributes: { aCrest, aPart, position }, index } } } of crowd.bodies) {
    assert.equal(aCrest.count, position.count);
    assert.ok(aPart.array.every((p) => PARTS[p]));
    for (let k = 0; k < index.count; k += 3) assert.equal(new Set([0, 1, 2].map((c) => aCrest.getX(index.getX(k + c)))).size, 1, 'a triangle belongs to one crest');
  }
  for (let i = 0; i < field.length; i++) assert.deepEqual(crowd.dyes.slice(i * PARTS.length * 4, (i + 1) * PARTS.length * 4), inRace(field[i].look.skin, new THREE.Color(COLORS[field[i].color].hex)).dye);
  assert.ok(crowd.scarves.geometry.attributes.aPart.array.every((p) => p === PART.left || p === PART.right));
});

test('on Low your own scarf has its pattern, and up close you have all your parts', () => {
  const low = resolveQuality({ quality: 'low' }), avatar = new Avatar({}), { mesh } = avatar.scarf;
  avatar.wear(cleanLook({ scarf: 'flame' }), 0);
  setLightMaterial(mesh, low);
  assert.match(mesh.material.fragmentShader, /patterned\(c, vCloth/);
  assert.equal(mesh.material.uniforms.uWeave.value, SCARVES.findIndex(({ id }) => id === 'flame'));
  assert.ok(mesh.geometry.attributes.aCloth, 'and the cloth knows where on it a point is');
  assert.doesNotMatch(crowdMaterial('cloth', 8, {}).fragmentShader, /patterned/, 'rivals are too far off for one');

  avatar.setQuality(low);
  const rough = avatar.body.geometry;
  avatar.closeUp(true);
  assert.equal(avatar.body.geometry, bodyOf({ crest: 'wings' }));
  avatar.wear(cleanLook({ crest: 'halo' }), 0);
  assert.equal(avatar.body.geometry, bodyOf({ crest: 'halo' }), 'also after a change of crest');
  avatar.wear(cleanLook(), 0);
  avatar.closeUp(false);
  assert.equal(avatar.body.geometry, rough);
});

test('a look reaches the other players', () => {
  let clock = 5e6;
  const hub = new Hub({ levels, now: () => clock, random: rng(3), log() {} });
  const join = (hello) => {
    const got = [], client = hub.open({ bufferedAmount: 0, send: (data) => typeof data === 'string' && got.push(JSON.parse(data)), close() {}, kill() {} }, '1.1.1.1');
    const say = (type, fields = {}) => hub.receive(client, JSON.stringify({ type, ...fields }), false);
    say('hello', { v: VERSION, ...hello });
    return { say, room: () => got.filter((m) => m.type === 'room').at(-1), sees: (name) => got.filter((m) => m.type === 'room').at(-1).players.find((p) => p.name === name)?.look };
  };
  const seen = (look) => { const { duo, ...rest } = { ...OLD, ...look }; return rest; };
  const ann = join({ name: 'Ann', color: 1, look: { skin: 'gilded', crest: 'horns', scarf: 'flame', duo: false, trail: 'comet', tint: 'sunset', reach: 'long' } });
  ann.say('create');
  const ben = join({ name: 'Ben', color: 2, look: { skin: 'tank', crest: 9, scarf: ['dots'], more: 'x' } }), old = join({ name: 'Old', color: 3 });
  for (const p of [ben, old]) p.say('join', { code: ann.room().code });
  assert.deepEqual(ben.sees('Ann'), { skin: 'gilded', crest: 'horns', scarf: 'flame', trail: 'comet', tint: 'sunset', reach: 'long' }, 'without duo, which only matters alone');
  assert.deepEqual(ann.sees('Ben'), seen(), 'a bad look is made good');
  assert.deepEqual(ann.sees('Old'), seen());
  ben.say('profile', { name: 'Ben', color: 2, look: { skin: 'phantom', crest: 'none', scarf: 'dots', duo: true } });
  assert.deepEqual(ann.sees('Ben'), seen({ skin: 'phantom', crest: 'none', scarf: 'dots' }));
  ben.say('leave');
  ben.say('join', { code: ann.room().code });
  assert.deepEqual(ann.sees('Ben'), seen({ skin: 'phantom', crest: 'none', scarf: 'dots' }), 'it belongs to the person, not to the seat');
});

test('the largest honest hello fits in one message', () => {
  const long = (list) => list.map((o) => o.id).sort((a, b) => b.length - a.length)[0];
  const hello = { type: 'hello', v: VERSION, token: 'f'.repeat(64), name: '\u{1F984}'.repeat(16), color: 7, look: { duo: false, ...Object.fromEntries(Object.entries(LISTS).map(([part, list]) => [part, long(list)])) } };
  assert.ok(Buffer.byteLength(JSON.stringify(hello)) < 512);
});

test('bots dress up, and keep their clothes for the whole visit', () => {
  const t = table({ people: [1], seed: 4 }), dressed = () => t.state.players.filter((p) => p.bot).map((p) => [p.id, p.look]);
  const before = dressed();
  assert.ok(before.every(([, look]) => known(look) && look.trail !== 'none' && look.tint === 'own'));
  assert.ok(new Set(before.map(([, look]) => JSON.stringify(look))).size > 1, 'they do not all look the same');
  t.race();
  assert.deepEqual(dressed(), before);
});

test('a face can stand on a page with many others', () => {
  const all = SKINS.flatMap(({ id: skin }) => CRESTS.map(({ id: crest }) => face({ look: { skin, crest, scarf: 'bands' }, color: 2 })));
  assert.equal(new Set(all).size, SKINS.length * CRESTS.length);
  for (const svg of [...all, face(), face({ look: null, color: 5 }), face({ look: { skin: '"><script>' }, color: 99 })]) {
    assert.match(svg, /^<svg [^>]*>[^]*<\/svg>$/);
    assert.doesNotMatch(svg, /\bid=|url\(|undefined|NaN|<script/);
  }
  const duo = { skin: 'courier', crest: 'ears', scarf: 'bands', duo: true };
  assert.match(face({ look: duo, color: 0 }), /#ff4f60/, 'red');
  assert.doesNotMatch(face({ look: { ...duo, duo: false }, color: 0 }), /#ff4f60/);
});
