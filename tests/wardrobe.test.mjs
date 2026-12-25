import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Color, Group, PerspectiveCamera, Scene, Vector3 } from 'three';
import { Trails, WIDTH } from '../src/actors/Trails.js';
import { SKIES, skyOf } from '../src/game/room.js';
import { EYE, HOME, NEAR, Wardrobe } from '../src/game/wardrobe.js';
import { Run } from '../src/game/run.js';
import { SKINS, cleanLook } from '../src/net/looks.js';
import { MOODS } from '../src/render/atmosphere.js';
import { COURSES } from '../src/world/courses.js';
import { Level } from '../src/world/level.js';
import { readBakes } from '../tools/bakes.mjs';

const bakes = readBakes(), build = (id) => new Level(COURSES[id], bakes[id]);
const dawn = build(1);

test('every skin has a sky, as complete as that of a map', () => {
  for (const { id } of SKINS) for (const [key, value] of Object.entries(MOODS.dawn)) assert.equal(skyOf(id)[key]?.length, value.length, `${id}: ${key}`);
  assert.ok(Object.keys(SKIES).every((id) => SKINS.some((s) => s.id === id)), 'and no sky is for nobody');
});

const room = (left, top, width, height) => ({ left, top, width, height });
function open(box = room(616, 0, 664, 720), [wide, high] = [1280, 720], still = false) {
  Object.assign(globalThis, { innerWidth: wide, innerHeight: high });
  const level = dawn, camera = new PerspectiveCamera(62, wide / high, 0.3, 6000), log = [], run = new Run(level), lamps = { value: 0 }, avatar = {
    look: { skin: 'courier' }, bodyMaterial: { userData: { uniforms: { uStudio: lamps, uFx: { value: [new Color(1, 0.5, 0.2)] } } } },
    reset: (position, yaw) => log.push(['reset', position.clone(), yaw]), setVisible: (on) => log.push(['visible', on]), update: (dt, now) => { avatar.now = { ...now, position: now.position.clone(), velocity: now.velocity.clone() }; }, closeUp: (on) => { avatar.near = on; },
    tread: (at, side) => { side.set(Math.cos(avatar.now.yaw), 0, -Math.sin(avatar.now.yaw)); return at.copy(avatar.now.position); },
  };
  const shown = () => ({ root: { visible: true }, fx: { visible: true } });
  const state = { level, run, pilot: null, view: shown() }, effects = shown(), drawn = new Vector3(), trails = new Trails(), trail = trails.own;
  const airs = [], atmosphere = { mood: MOODS.dawn, shadowRadius: 150, sun: { shadow: { normalBias: 0.09 } }, envScene: new Scene(), setMood(mood, { environment = true } = {}) { this.mood = mood; airs.push([mood, environment]); }, setShadowQuality(size, radius) { this.shadowRadius = radius; } };
  const pipeline = { quality: { shadow: 3072, radius: 150 }, setMood() {}, setCourse(track) { this.track = track; } }, stage = { root: new Group(), lamps: new Group(), place() {}, glow() {} };
  const wardrobe = new Wardrobe({ state, avatar, trail, effects, camera, drawn, atmosphere, pipeline, stage, box: () => box, calm: { matches: still }, outside: () => { atmosphere.setMood(MOODS.dawn); atmosphere.setShadowQuality(3072, 150); } });
  wardrobe.enter();
  const wait = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) wardrobe.update(1 / 60); };
  wait(0.05);
  // Where a point beside the courier is on the screen, in pixels.
  const seen = (y = 0) => { camera.updateMatrixWorld(); const p = drawn.clone().setY(drawn.y + y).project(camera); return { x: (p.x + 1) / 2 * wide, y: (1 - p.y) / 2 * high }; };
  // 1 when the camera looks the courier in the face, -1 when it stands behind them.
  const facing = () => { const { yaw } = avatar.now, x = camera.position.x - drawn.x, z = camera.position.z - drawn.z; return (-Math.sin(yaw) * x - Math.cos(yaw) * z) / Math.hypot(x, z); };
  return { wardrobe, state, avatar, lamps, airs, atmosphere, stage, trails, trail, effects, camera, drawn, log, wait, seen, facing };
}

test('the courier stands in the middle of the free part of any screen and fits it', () => {
  for (const [name, size, box] of [
    ['720p', [1280, 720], room(616, 0, 664, 720)], ['wide', [2560, 1080], room(850, 0, 1710, 1080)], ['phone on its side', [844, 390], room(519, 0, 325, 390)],
    ['small phone on its side', [568, 320], room(485, 0, 83, 320)], ['phone', [390, 844], room(0, 47, 390, 200)], ['tablet', [820, 1180], room(0, 60, 820, 480)],
  ]) {
    const { seen } = open(box, size), middle = seen(), feet = seen(-1), top = seen(0.95), slack = size[1] * 0.02;
    assert.ok(Math.abs(middle.x - box.left - box.width / 2) < slack, `${name}: beside the middle by ${middle.x - box.left - box.width / 2}`);
    assert.ok(Math.abs((feet.y + top.y) / 2 - box.top - box.height / 2) < slack * 2, `${name}: above the middle`);
    assert.ok(top.y > box.top - slack && feet.y < box.top + box.height + slack, `${name}: from ${top.y} to ${feet.y}`);
  }
});

test('the picture of 720p is the one from the design', () => {
  const { camera, drawn } = open();
  assert.ok(Math.abs(camera.fov - 36.9) < 0.5);
  assert.ok(Math.abs(camera.position.distanceTo(drawn) - Math.hypot(NEAR, EYE)) < 1e-6);
});

test('it shows the face, the back for as long as it is about scarves, and the face again', () => {
  const { wardrobe, wait, facing, avatar } = open();
  assert.ok(facing() > 0.85);
  wardrobe.face('scarf');
  wait(1.8);
  assert.ok(facing() < -0.85, `${facing()}`);
  wardrobe.show('scarf');
  wait(6);
  assert.ok(facing() < -0.85, 'one that is put on is still seen');
  assert.equal(avatar.now.burst, 0);
  wardrobe.face('crest');
  wait(1.8);
  assert.ok(facing() > 0.85);
  assert.equal(avatar.now.burst, 0, 'only looking at crests is no reason to spin');
  wardrobe.turn(200);
  assert.ok((wait(0.02), facing()) < 0.4, 'a drag turns them');
  wardrobe.show('skin');
  wait(0.02);
  assert.ok(facing() > 0.85 && avatar.now.burst > 0.9, 'a new skin turns them back, with a spin');
});

test('wrist vapours need wind, and only while there is one to see', () => {
  const { wardrobe, wait, avatar, camera } = open();
  avatar.look = cleanLook();
  wait(0.02);
  assert.equal(avatar.now.wind, null, 'the one that everybody has only shows in flight');
  wardrobe.face('vapour');
  wait(0.02);
  const { wind } = avatar.now, right = new Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  assert.ok(wind.length() > 3 && wind.clone().normalize().dot(right) > 0.9, 'it blows across the picture');
  wardrobe.face('skin');
  wait(0.02);
  assert.equal(avatar.now.wind, null);
  avatar.look = cleanLook({ vapour: 'aurora' });
  wait(0.02);
  assert.ok(avatar.now.wind, 'one from the shop is always there');
});

test('a look can be tried on, and whoever leaves has their own on again', () => {
  const { wardrobe } = open(), worn = [];
  wardrobe.suit = () => worn.push(wardrobe.trying?.skin ?? 'their own');
  wardrobe.try(null);
  assert.deepEqual(worn, [], 'nothing to take off');
  wardrobe.try(cleanLook({ skin: 'solaris' }));
  wardrobe.try(null);
  wardrobe.try(cleanLook({ skin: 'obsidian' }));
  wardrobe.leave();
  assert.deepEqual(worn, ['solaris', 'their own', 'obsidian', 'their own']);
  assert.equal(wardrobe.trying, null);
});

test('whoever has bought something throws their arms up, and brings them down again', () => {
  const { wardrobe, wait, avatar } = open();
  assert.equal(avatar.now.cheer, 0);
  wardrobe.cheer();
  wait(0.1);
  assert.ok(avatar.now.cheer === 1 && avatar.now.burst > 0.5);
  wait(2);
  assert.equal(avatar.now.cheer, 0);
  const calm = open(undefined, undefined, true);
  calm.wardrobe.cheer();
  calm.wait(0.1);
  assert.equal(calm.avatar.now.cheer, 0, 'not for people who want no motion');
});

test('without motion there is no spin and no swing', () => {
  const { wardrobe, wait, facing, avatar } = open(undefined, undefined, true);
  wardrobe.show('crest');
  wait(0.02);
  assert.equal(avatar.now.burst, 0);
  wardrobe.show('scarf');
  wait(0.02);
  assert.ok(facing() < -0.85);
});

test('leaving goes on with the flight', () => {
  const { wardrobe, state, avatar, atmosphere, stage, lamps, effects, drawn, log, wait } = open(), { flight } = state.run, at = flight.position.clone(), { clock } = state.run;
  const all = () => [effects, state.view].flatMap((each) => [each.root.visible, each.fx.visible]);
  assert.deepEqual(all(), [false, false, false, false], 'the map and the ropes are out of sight');
  assert.ok(stage.root.visible && lamps.value === 1 && stage.lamps.parent === atmosphere.envScene);
  assert.ok(atmosphere.shadowRadius < 5 && atmosphere.sun.shadow.normalBias < 0.02, 'with shadows as fine as the armour');
  assert.equal(avatar.near, true, 'and the courier has all its parts');
  wait(2);
  assert.ok(state.run.clock === clock && flight.position.equals(at), 'the flight waits');
  wardrobe.leave();
  assert.deepEqual(all(), [true, true, true, true]);
  assert.ok(!stage.root.visible && lamps.value === 0 && !stage.lamps.parent && !wardrobe.open && !avatar.near);
  assert.deepEqual([atmosphere.mood, atmosphere.shadowRadius, atmosphere.sun.shadow.normalBias], [MOODS.dawn, 150, 0.09]);
  assert.deepEqual(log.at(-1), ['visible', true]);
  assert.ok(log.at(-2)[1].equals(at) && avatar.now.position.equals(at) && drawn.equals(at));
  state.run.state = 'dead';
  wardrobe.enter();
  wardrobe.leave();
  assert.deepEqual(log.at(-1), ['visible', false], 'nobody is there between a fall and the way back');
});

test('a map that comes up behind the menu meanwhile stays out of sight', () => {
  const { state, atmosphere, drawn, wait } = open();
  Object.assign(state, { view: { root: { visible: true }, fx: { visible: true } } });
  atmosphere.setMood(MOODS.storm);
  atmosphere.setShadowQuality(3072, 150);
  wait(0.02);
  assert.ok(!state.view.root.visible && !state.view.fx.visible);
  assert.equal(atmosphere.mood, skyOf('courier'));
  assert.ok(atmosphere.shadowRadius < 5 && drawn.equals(HOME));
});

test('another skin brings its own sky, step by step', () => {
  const { avatar, atmosphere, airs, wait } = open();
  assert.equal(atmosphere.mood, skyOf('courier'), 'there at once for whoever comes in');
  airs.length = 0;
  avatar.look = { skin: 'shogun' };
  wait(0.3);
  assert.ok(airs.length > 5 && airs.every(([mood, mirrored]) => mood !== skyOf('shogun') && !mirrored), 'on the way there');
  wait(1);
  assert.deepEqual([atmosphere.mood, airs.at(-1)[1]], [skyOf('shogun'), true], 'and mirrored once it stands still');
  const count = airs.length;
  wait(0.5);
  assert.equal(airs.length, count, 'nothing is worked out again after that');

  const still = open(undefined, undefined, true);
  still.avatar.look = { skin: 'shogun' };
  still.wait(0.02);
  assert.equal(still.atmosphere.mood, skyOf('shogun'), 'without motion it is there at once');
});

test('for a trail they take off, and it streams away behind them', () => {
  const { wardrobe, avatar, trails, trail, drawn, wait, seen } = open();
  assert.ok(avatar.now.grounded && !trail.shown, 'nobody who stands has one');
  wardrobe.fly(true);
  wait(3);
  assert.ok(!avatar.now.grounded && avatar.now.position.y > drawn.y + 0.5 && avatar.now.velocity.length() > 40, 'the pose of a flight');
  assert.ok(avatar.now.position.distanceTo(drawn) < 1.6, 'on the spot');
  trails.update();
  const { out } = trail, way = new Vector3(-Math.sin(avatar.now.yaw), 0, -Math.cos(avatar.now.yaw)), back = [], young = [];
  for (let k = 0; k < out.length; k += WIDTH) if (trail.now - out[k + 3] < 1.1) back.push(-way.dot(new Vector3(out[k], out[k + 1], out[k + 2]).sub(avatar.now.position))), young.push(trail.now - out[k + 3]);
  assert.ok(Math.abs(back[0]) < 0.01 && back.every((far, i) => !i || far >= back[i - 1] - 0.01), 'it starts at them and leads away');
  assert.ok(back.at(-1) > 9 && back.at(-1) < 16, `${back.at(-1)} m of it fit behind the platform`);
  // They stand to the left, which leaves the rest of the room to the trail.
  const { x } = seen(0.9);
  assert.ok(x > 616 && x < 616 + 664 * 0.45, `${x}`);

  wardrobe.turn(Math.PI / 0.011);
  wardrobe.show('tint');
  wait(0.1);
  assert.ok(avatar.now.burst > 0.7, 'a new colour comes with a roll');
  assert.ok(Math.abs(avatar.now.yaw - Math.PI) < 1e-6, 'and leaves them the way they were turned');
  wardrobe.fly(false);
  wait(4);
  assert.ok(avatar.now.grounded && avatar.now.position.equals(drawn) && !trail.shown, 'back on the platform');
  wardrobe.fly(true);
  wait(1);
  wardrobe.leave();
  assert.ok(!trail.shown && trail.origin.length() === 0, 'nothing of it is left for the flight');
});

test('without motion they are in the air at once and hold still', () => {
  const { wardrobe, avatar, wait } = open(undefined, undefined, true);
  wardrobe.fly(true);
  wait(0.02);
  const at = avatar.now.position.clone();
  wardrobe.show('trail');
  wait(1);
  assert.ok(!avatar.now.grounded && avatar.now.position.distanceTo(at) < 1e-6 && avatar.now.burst === 0);
});
