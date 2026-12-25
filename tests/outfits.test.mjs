import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { Avatar } from '../src/actors/Avatar.js';
import { bodyOf } from '../src/actors/bodies.js';
import { FABS } from '../src/actors/fabrics.js';
import { MODELS } from '../src/actors/models/index.js';
import { PART, PARTS } from '../src/actors/paint.js';
import { LIVERIES, inRace, swatches } from '../src/actors/skins.js';
import { SHOULDER } from '../src/actors/skeleton.js';
import { CRESTS, OUTFITS, SKINS, cleanLook } from '../src/net/looks.js';
import { COLORS } from '../src/net/protocol.js';
import { HELMETS } from '../src/ui/helmets/index.js';
import { face } from '../src/ui/face.js';

// OUTFIT=shogun,drake node --test tests/outfits.test.mjs   only looks at these
const only = process.env.OUTFIT?.split(','), wanted = OUTFITS.filter(({ id }) => !only || only.includes(id)), MOST = 55000;
const HAND = [SHOULDER[0] - 0.07, 0.896, SHOULDER[2]];   // where the rope leaves the left wrist, see MUZZLE in Avatar.js

// What somebody flying behind sees: which part covers each spot of a square two metres wide, in steps of a centimetre.
const SIDE = 240;
function behind(shape) {
  const { position: { array: p }, aPart: { array: part } } = shape.attributes, index = shape.index.array, near = new Float32Array(SIDE * SIDE).fill(-9), seen = new Int8Array(SIDE * SIDE).fill(-1);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3], n = Math.ceil(Math.max(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]), Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1]), Math.hypot(p[c] - p[b], p[c + 1] - p[b + 1])) / 0.007) || 1;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v, at = Math.round((p[a] * w + p[b] * u + p[c] * v) * 100 + SIDE / 2) + SIDE * Math.round((p[a + 1] * w + p[b + 1] * u + p[c + 1] * v) * 100 + 4), z = p[a + 2] * w + p[b + 2] * u + p[c + 2] * v;
      if (at >= 0 && at < near.length && z > near[at]) { near[at] = z; seen[at] = part[index[t]]; }
    }
  }
  return seen;
}
const backs = new Map(wanted.map(({ id, skins: [{ id: skin }] }) => [id, behind(bodyOf({ skin }))]));

for (const { id, name, skins } of wanted) test(`${name}: a sound body`, () => {
  const [{ id: skin }] = skins, whole = bodyOf({ skin }), { position, normal, aPart, aSurf, aFab, skinWeight, skinIndex } = whole.attributes, bones = new Avatar().bone.length;
  for (const [key, { array }] of Object.entries(whole.attributes)) assert.ok(array.every(Number.isFinite), `${key} has a broken number`);
  assert.ok(whole.index.count / 3 <= MOST, `${whole.index.count / 3} triangles, of ${MOST}`);
  assert.ok(aPart.array.every((p) => PARTS[p]), 'every point has a part');
  let low = 9, close = 9;
  for (let i = 0; i < position.count; i++) {
    const w = skinWeight.array.subarray(i * 4, i * 4 + 4), [x, y, z] = position.array.subarray(i * 3, i * 3 + 3);
    if (Math.abs(w[0] + w[1] + w[2] + w[3] - 1) > 1e-3) assert.fail(`the point at ${x} ${y} ${z} hangs on no bone`);
    low = Math.min(low, y);
    close = Math.min(close, Math.hypot(x - HAND[0], y - HAND[1], z - HAND[2]));
  }
  assert.ok(skinIndex.array.every((b) => b < bones));
  assert.ok(low > -0.03 && low < 0.02, `the soles stand at ${low}`);
  assert.ok(close < 0.03, `the rope would come out of the air, ${close} m from the launcher`);
  assert.ok(aFab.array.every((v, i) => i % 4 !== 2 || Object.values(FABS).some(({ id: k }) => k === Math.floor(v + 0.001))), 'every material is known');
  assert.ok(aSurf.count === normal.count);
  // Bones that only some outfits have must have a place here before anything hangs on them.
  const avatar = new Avatar();
  avatar.wear(cleanLook({ skin }), 0);
  const used = new Set();
  for (let i = 0; i < skinIndex.array.length; i++) if (skinWeight.array[i] > 0) used.add(skinIndex.array[i]);
  for (const i of used) { let bone = avatar.bone[i]; while (bone.parent?.isBone) bone = bone.parent; assert.equal(bone.name, 'hips', `${avatar.bone[i].name} hangs on nothing`); }
});

for (const { id, name, skins } of wanted) test(`${name}: left is left, and a race can be told apart from behind`, () => {
  const { position, aPart } = bodyOf({ skin: skins[0].id, crest: 'none' }).attributes, count = { left: 0, right: 0 };
  for (let i = 0; i < aPart.count; i++) {
    const part = PARTS[aPart.array[i]], [x, y, z] = position.array.subarray(i * 3, i * 3 + 3);
    if (y > 1.42 && y < 1.6 && Math.hypot(x, z) < 0.23) continue;   // the scarf goes all the way round the neck
    if (part === 'left') { count.left++; assert.ok(x < 0.16, 'red strays to the right'); }
    if (part === 'right') { count.right++; assert.ok(x > -0.16, 'blue strays to the left'); }
  }
  assert.ok(Math.abs(count.left - count.right) < 0.15 * count.left, `${count.left} points of red and ${count.right} of blue`);
  assert.ok(count.left > 200, 'too little of the two hook colours');
  if (id === 'courier') return;
  const seen = backs.get(id), body = seen.filter((p) => p >= 0).length, worn = seen.filter((p) => [PART.shell, PART.left, PART.right].includes(p)).length;
  assert.ok(worn / body > 0.22, `${Math.round(100 * worn / body)}% of the back takes the racer's colour, at least 22% should`);
});

for (const { id, name, skins } of wanted) test(`${name}: every crest shows on this head`, () => {
  const bare = bodyOf({ skin: skins[0].id, crest: 'none' }), n = bare.attributes.position.count, ray = new THREE.Raycaster(), mesh = new THREE.Mesh(bare, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), at = new THREE.Vector3(), out = new THREE.Vector3();
  for (const { id: crest } of CRESTS) {
    if (crest === 'none') continue;
    const { position } = bodyOf({ skin: skins[0].id, crest }).attributes, tops = [];
    for (let i = n; i < position.count; i += Math.ceil((position.count - n) / 60)) tops.push(i);
    assert.ok(position.count > n, `${crest} is missing`);
    const free = tops.filter((i) => { at.fromArray(position.array, i * 3); out.set(at.x, at.y - 1.67, at.z).normalize(); ray.set(at, out); ray.far = 0.5; return !ray.intersectObject(mesh).length; });
    assert.ok(free.length / tops.length > 0.45, `${crest} is ${Math.round(100 - 100 * free.length / tops.length)}% inside the head`);
  }
});

for (const { id, name, skins } of wanted) test(`${name}: its colours and its drawing`, () => {
  const model = MODELS[id];
  assert.deepEqual(Object.keys(model.skins), skins.map((s) => s.id), 'the model and the list name the same skins');
  for (const { id: skin } of skins) {
    const { dye, finish, wash, fx } = LIVERIES[skin];
    assert.ok([...dye, ...finish, wash, ...fx.flatMap((c) => c.toArray())].every(Number.isFinite), skin);
    assert.ok(Object.values(swatches(skin)).every(Number.isInteger), `${skin} has a colour for every part`);
    for (const { hex } of COLORS) assert.ok([...inRace(skin, new THREE.Color(hex)).dye].every((v) => v >= 0 && v < 200), `${skin} in a race`);
  }
  assert.equal(new Set(skins.map((s) => [...LIVERIES[s.id].dye].join())).size, skins.length, 'no two of its colours are the same');
  if (id === 'courier') return;
  assert.ok(skins.length >= 3 && HELMETS[id]);
  const plain = face({ look: cleanLook({ skin: skins[0].id }), color: 0 });
  assert.notEqual(plain, face({ look: cleanLook({ skin: skins[0].id, crest: 'none' }), color: 0 }), 'its own crest is drawn');
  assert.ok(plain.length < 9000, `${plain.length} letters for a small picture`);
});

test('no two outfits look alike from behind', () => {
  const all = [...backs];
  for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) {
    let both = 0, either = 0;
    for (let k = 0; k < SIDE * SIDE; k++) { const a = all[i][1][k] >= 0, b = all[j][1][k] >= 0; both += a && b; either += a || b; }
    assert.ok(both / either < 0.93, `${all[i][0]} and ${all[j][0]} share ${Math.round(100 * both / either)}% of their outline`);
  }
});

test('every skin is one of an outfit', () => {
  assert.equal(new Set(SKINS.map((s) => s.id)).size, SKINS.length);
  assert.deepEqual(Object.keys(MODELS).sort(), OUTFITS.map((o) => o.id).sort());
  for (const { id, skins } of OUTFITS) assert.equal(skins[0].id, id, 'the first skin of an outfit has its name');
});
