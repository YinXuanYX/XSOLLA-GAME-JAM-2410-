import { BufferAttribute, BufferGeometry, Camera, DoubleSide, Group, HalfFloatType, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, UnsignedByteType, Vector3, WebGLCubeRenderTarget, WebGLRenderTarget } from 'three';
import { made } from '../../core/made.js';
import { target } from '../../render/pass.js';
import * as air from '../maps/house/air.js';
import * as art from '../maps/house/art.js';
import * as baked from '../maps/house/baked.js';
import { OPEN as CLEAR } from '../maps/house/decor.js';
import { Scraps } from '../maps/house/draught.js';
import * as paint from '../maps/house/garden/paint.js';
import { yard as sunlit } from '../maps/house/garden/shade.js';
import { Yard } from '../maps/house/garden/view.js';
import { BOXES, onLow, roomMaterial, shared } from '../maps/house/material.js';
import { Toast, Train } from '../maps/house/moving.js';
import { apart } from '../maps/house/parts.js';
import { DOORS, HALL, KITCHEN, OPEN, PARLOUR, SEEN, WINDOWS, doorAt, irisAt, roomAt } from '../maps/house/plan.js';
import { house } from '../maps/house/rooms.js';
import { allRound } from '../maps/house/round.js';
import * as stuff from '../maps/house/stuff.js';
import { Ribbon } from '../ribbon.js';
import { native } from './plan.js';

// Small Wonder as a chase shows it. See SIGHTS and BRUSHES in sights.js for what these have to do.
//
// A stretch only builds the rooms that can be seen from it, and the garden only if that can. Marbles, darts, bubbles and
// whatever else a chase has no rules for stay at home.

// ---- what can be seen ----

// From the stairs on everything lies one behind the other, and these are the holes in the walls between.
const CHAIN = ['stairs', 'hall', 'kitchen', 'parlour', 'garden'], SPARE = 30;
const HOLES = [[HALL.max[2], [{ x: -65, w: 330 }]], [(HALL.min[2] + KITCHEN.max[2]) / 2, [DOORS.kitchen]], [(KITCHEN.min[2] + PARLOUR.max[2]) / 2, [DOORS.arch]], [PARLOUR.min[2], [DOORS.garden, ...WINDOWS.filter((w) => w.room === 'parlour').map(({ at, w }) => ({ x: at[0], w }))]]];
// Where straight lines get out of the last hole on the way from one of them to another: a list of places in it. Whoever looks
// may be a little off the line, hence `SPARE`.
function through(eye, from, to) {
  let ways = [[-Infinity, Infinity, eye.x]], z = eye.z; const steps = Array.from({ length: Math.abs(to - from) }, (_, i) => (to > from ? from + i : from - 1 - i));
  for (const i of steps) {
    const [wall, holes] = HOLES[i], far = wall - eye.z || 1e-3; z = wall;
    ways = ways.flatMap(([a, b]) => holes.map(({ x, w }) => { const l = (x - w / 2 - SPARE - eye.x) / far, r = (x + w / 2 + SPARE - eye.x) / far; return [Math.max(a, Math.min(l, r)), Math.min(b, Math.max(l, r)), x]; })).filter(([a, b]) => a < b);
  }
  return ways.map(([a, b]) => ({ x: eye.x + ((a + b) / 2) * (z - eye.z), z }));
}
// The squall at the end of a stretch hides what is right behind it.
const CLOUD = [-100, -50, 0, 50, 100], THICK = 90;
const hides = (heart, eye, { x, z }) => heart.some((c) => { const dx = x - eye.x, dz = z - eye.z, t = ((c.x - eye.x) * dx + (c.z - eye.z) * dz) / (dx * dx + dz * dz); return t > 0 && t < 1 && Math.hypot(eye.x + t * dx - c.x, eye.z + t * dz - c.z) < THICK; });

// The rooms a stretch shows, and whether it shows the garden.
export function outlookOf(track, { a, b, first }, light) {
  const rooms = new Set(), eye = new Vector3(), heart = CLOUD.map((d) => track.at(Math.min(track.length, b + d), new Vector3())); let inside = false, garden = false;
  // It comes out of one squall and goes into the next, whose mouth is 150 m before the end.
  for (let s = first ? a : a + 30; s < b - 70; s += 10) {
    const here = roomAt(track.at(s, eye)), at = CHAIN.indexOf(here), clear = s < b - 140;
    inside ||= here !== 'garden';
    if (here === 'garden') garden = true;
    else for (const name of SEEN[here]) {
      const to = CHAIN.indexOf(name), ways = at < 0 || to < 0 || to === at ? null : through(eye, at, to);
      if (ways && (!ways.length || (!clear && Math.abs(to - at) > 1))) continue;
      rooms.add(name);
      // From the kitchen Low only shows the painted garden.
      if (name === 'garden' && clear && !(light && here === 'kitchen') && ways.some((hole) => !hides(heart, eye, hole))) garden = true;
    }
  }
  // Out in the garden the front of the house is enough, with panes where you would look into the parlour.
  if (garden) rooms.add('garden');
  return { rooms, garden, inside };
}

// ---- what is on the graphics card ----

// Each thing once for each chase, by name. Two stretches of this map can be there at the same time, so a thing goes when the
// last of them lets go of it.
const shelves = new WeakMap();
class Things {
  constructor(level) { if (!shelves.has(level)) shelves.set(level, new Map()); this.shelf = shelves.get(level); this.mine = new Map(); }
  get(name, make) {
    const { shelf, mine } = this; if (mine.has(name)) return mine.get(name);
    let kept = shelf.get(name); if (!kept) shelf.set(name, kept = { thing: make(), uses: 0 });
    kept.uses++; mine.set(name, kept.thing);
    return kept.thing;
  }
  // Paints whatever nobody has painted yet.
  *paint(renderer, place) { for (const [name, thing] of this.mine) if (thing.paint && !thing.painted) { place.doing = `paint ${name}`; yield* thing.paint(renderer); thing.painted = true; } }
  back() { for (const [name, thing] of this.mine) { const kept = this.shelf.get(name); if (--kept.uses) continue; this.shelf.delete(name); thing.dispose(); } this.mine.clear(); }
}

// What things are made of. Map 13 keeps its own for as long as the page is open.
class Stuff {
  constructor(q) { this.side = q.light ? 512 : 1024; }
  *paint(renderer) {
    if (shared.tStuff.value.image.width >= this.side) return;
    yield stuff.painters(); this.stack = stuff.stackOf(renderer, this.side); yield* stuff.strokes(renderer, this.stack);
    this.was = shared.tStuff.value; shared.tStuff.value = this.stack.texture;
  }
  dispose() { this.stack?.dispose(); if (this.was) shared.tStuff.value = this.was; }
}

// The light of the house, in strips that each take little to send.
const STRIPS = 8, dark = shared.tBaked.value;
class Light {
  constructor() {
    if (typeof document === 'undefined') return;
    this.coming = baked.fetchLight(STRIPS).then((strips) => { if (this.gone) for (const image of strips.flat()) image.close(); else this.strips = strips; }).catch((error) => console.warn('Small Wonder lighting unavailable', error));
  }
  *paint(renderer) {
    const { strips } = this; if (!strips) return;
    this.strips = null; this.baked = target(strips[0][0].width, strips.reduce((sum, [{ height }]) => sum + height, 0), { type: UnsignedByteType });
    yield* baked.strokes(renderer, this.baked, strips); shared.tBaked.value = this.baked.texture;
  }
  dispose() { this.gone = true; for (const image of this.strips?.flat() ?? []) image.close(); this.baked?.dispose(); shared.tBaked.value = dark; }
}

// The pictures in the frames and on the rug. A frame stays empty until its photo has come.
class Art {
  constructor(q) { this.cell = q.light ? 128 : 256; if (typeof document !== 'undefined') this.coming = art.photos().then((list) => { this.list = list; }); }
  *paint(renderer) {
    if (shared.tArt.value) return;
    const sheet = this.sheet = art.blankSheet(this.cell); yield; yield* art.crayons(sheet); yield* this.photos();
    renderer.initTexture(sheet); shared.tArt.value = sheet;
  }
  *photos() { const { list, sheet } = this; if (!list || !sheet) return; this.list = null; yield* art.paste(sheet, list); sheet.needsUpdate = true; }
  dispose() { if (!this.sheet) return; this.sheet.dispose(); if (shared.tArt.value === this.sheet) shared.tArt.value = null; }
}

// The garden as a camera sees it that looks at something else: what lies behind every window and between the trees.
class Backdrop {
  constructor(q) { this.garden = new air.Garden(); this.scene = this.garden.mesh; this.size = q.light ? 256 : 512; }
  get fade() { return this.garden.uniforms.uFade.value; }
  *paint(renderer) {
    let cube = air.painted(); if (!cube) { yield air.brushes(); cube = this.cube = air.cubeOf(this.size); yield* air.strokes(renderer, cube); }
    this.garden.uniforms.tCube.value = cube.texture;
  }
  dispose() { this.cube?.dispose(); this.garden.dispose(); }
}

// ---- the rooms ----

const pieces = (light) => made(`chase house ${light}`, () => { const { parts, blind } = house(); return { blind, rooms: Object.fromEntries(Object.entries(parts).map(([name, list]) => [name, apart(list, light)])) }; });
const HANDY = { loft: () => new Train(), kitchen: (level) => new Toast(level), stairs: (level) => new Scraps(level) };

class Room {
  constructor(name, level, q) {
    this.name = name; this.scene = new Group(); this.fx = new Group(); this.material = roomMaterial(name, BOXES[name]);
    this.meshes = pieces(Boolean(q.light)).rooms[name].map((g) => { const mesh = new Mesh(g, this.material); mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.name = name; return mesh; });
    this.art = this.meshes.some(({ geometry }) => geometry.userData.art); this.scene.add(...this.meshes);
    // What moves in it.
    const handy = this.handy = HANDY[name]?.(level); if (handy) { handy.setQuality?.(q); this.scene.add(...handy.cars ?? handy.slices?.map(({ mesh }) => mesh) ?? [handy.mesh]); if (handy.slots) this.fx.add(handy.slots); }
    if (name === 'stairs') this.scene.add(this.window = air.greatWindow());
    const panes = [...WINDOWS, ...OPEN].filter((w) => w.room === name); if (!q.light && panes.length) { this.beams = new air.Beams(panes); this.beams.setQuality(q); this.fx.add(this.beams.mesh); }
  }

  // On High what shines mirrors the room: a picture all round from its middle, softened for things that shine less.
  *mirror(renderer, scene, soft, within) {
    const cube = this.cube = new WebGLCubeRenderTarget(128, { type: HalfFloatType }); yield* allRound(renderer, scene, cube, new Vector3(...BOXES[this.name].eye), 2, 4000, within);
    const { material } = this, picture = this.picture = soft.fromCubemap(cube.texture); material.envMap = picture.texture; material.userData.room.uMirror.value = 1; cube.dispose(); this.cube = null;
  }

  update(now, here, seen, eye, pipeline) {
    const shown = this.scene.visible = this.fx.visible = seen; if (!shown) return;
    // The room you are in goes first, because it hides most of the others.
    for (const mesh of this.meshes) mesh.renderOrder = here === this.name ? 0 : 1;
    this.handy?.update(now, eye); this.beams?.update(pipeline);
  }

  dispose() {
    for (const { geometry } of this.meshes) geometry.dispose();
    const { material } = this; if (this.picture) { material.envMap = null; material.userData.room.uMirror.value = 0; }
    for (const part of [this.handy, this.beams, this.cube, this.picture, this.window?.geometry, this.window?.material]) part?.dispose();
  }
}

// Sends shapes to the graphics card, about a megabyte a step, by drawing nothing of them. Whoever first draws a whole room
// would else send all of it at once.
function* sent(renderer, meshes) {
  const scene = new Scene(), nowhere = new WebGLRenderTarget(1, 1), eye = new Camera(); let corners = 0;
  for (const { geometry, material } of meshes) {
    const was = renderer.getRenderTarget(), { count } = geometry.drawRange; scene.children = [Object.assign(new Mesh(geometry, material), { frustumCulled: false })];
    geometry.drawRange.count = 0; renderer.setRenderTarget(nowhere); renderer.render(scene, eye); renderer.setRenderTarget(was); geometry.drawRange.count = count;
    if ((corners += geometry.attributes.position.count) > 25000) { corners = 0; yield; }
  }
  nowhere.dispose(); yield;
}

// Draws with the painted trees at their full height, which fade away where the real garden stands.
const unveiled = ({ fade }, draw) => { const { x, y } = fade; fade.set(0, 0); draw(); fade.set(x, y); };

// A picture of every room that has none yet. They are drawn the plain way Low draws them, which costs little and needs no
// shaders of its own.
function* mirrors(renderer, backdrop, rooms, green) {
  const fresh = rooms.filter((room) => !room.picture); if (!fresh.length) return;
  const plain = onLow(false), scene = new Scene(), soft = new PMREMGenerator(renderer), { garden } = backdrop;
  const copies = rooms.map((room) => { const copy = new Group(); copy.name = room.name; for (const { geometry } of room.meshes) copy.add(new Mesh(geometry, plain)); if (room.window) copy.add(new Mesh(room.window.geometry, room.window.material)); return copy; });
  scene.add(...copies, new Mesh(garden.mesh.geometry, garden.mesh.material)); scene.traverse((o) => { o.matrixAutoUpdate = false; }); scene.children.at(-1).frustumCulled = false; scene.children.at(-1).renderOrder = 901;
  // Three only makes the brush it softens with when it first needs it, and would hold up the page for its shader then.
  soft._setSize(128); soft._allocateTargets().dispose(); soft.compileCubemapShader(); yield [plain, garden.mesh.material, ...rooms.flatMap(({ window }) => (window ? [window.material] : [])), soft._blurMaterial, soft._cubemapMaterial];
  yield* sent(renderer, copies.flatMap((copy) => copy.children));
  for (const room of fresh) {
    const seen = SEEN[room.name], out = green && seen.includes('garden') ? green.yard : null; for (const copy of copies) copy.visible = seen.includes(copy.name);
    // The garden only lends itself, it hangs somewhere else.
    if (out) { scene.children.push(out.root); yield green.brushes; }
    yield* room.mirror(renderer, scene, soft, (draw) => unveiled(backdrop, out ? () => out.calmly(draw, new Vector3(...BOXES[room.name].eye)) : draw)); if (out) scene.children.pop();
    yield;
  }
  soft.dispose();
}

// Keeps the sun out of the joints between a wall and its trim.
class Shutters {
  constructor() { this.scene = Object.assign(new Mesh(new BufferGeometry().setAttribute('position', new BufferAttribute(pieces(false).blind, 3)), new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: DoubleSide })), { castShadow: true, matrixAutoUpdate: false }); }
  dispose() { this.scene.geometry.dispose(); this.scene.material.dispose(); }
}

// ---- the garden ----

// How close to the pond a stretch has to come for its mirror to matter.
const POND = new Vector3(-1290, 0, -4600), NEAR = 1300;
class Garden {
  constructor(level, q) { this.q = q; this.yard = new Yard(level, { slow: true, scenery: true }); }
  *raise() {
    const { yard, q } = this; yield* yard.raising; yard.setQuality(q);
    // Low has no beams in the air and draws every flower the lean way.
    if (q.light) { yard.rays.mesh.removeFromParent(); for (const { close } of yard.meadow.beds) close.removeFromParent(); }
    Object.assign(this, { scene: yard.root, under: yard.land.fx, fx: yard.fx });
    // What nobody would think of sending ahead: the fireflies, and bark for up close, which is only put on once you are there.
    this.spare = [yard.flies, ...q.light ? [] : yard.flora.wood.map(({ userData, material }) => new Mesh(userData.full, material))];
  }
  *paint(renderer) { yield* this.yard.drawing(renderer, true); }
  // The paint of all that stands still in it.
  get brushes() { return [...new Set(this.yard.still.map((m) => m.material))]; }
  *mirror(renderer, backdrop) {
    if (this.yard.seen) return;
    const scene = new Scene(); scene.children.push(this.yard.root, backdrop.garden.mesh); yield [...this.brushes, backdrop.garden.mesh.material]; yield* this.yard.mirroring(renderer, scene, (draw) => unveiled(backdrop, draw));
  }
  dispose() { const { yard } = this, coat = yard.wings?.feather.uniforms.tCoat.value; if (yard.bells) yard.dispose(); coat?.dispose(); sunlit.tLie.value?.dispose(); }
}

// The tape that shows the way round the oak, only as long as the stretch needs it. It counts its metres from its own start.
function tape(own, { a, b }, light) {
  const { ribbon } = own.course, span = ribbon.spans.find(([from, to]) => from < b && to > a); if (!span) return null;
  const from = span[0] - 30, length = Math.min(b, span[1]) + 30 - from, tape = new Ribbon({ track: { length, leaps: [], step: 1 }, flown: (s, out) => own.flown(s + from, out), upAt: () => 1, course: { ribbon: { ...ribbon, spans: [[30, span[1] - from]] } } }), run = { s: 0, state: null };
  if (light) tape.mesh.material.defines.LIGHT = 1;
  return { fx: tape.mesh, update({ dt, run: { s, state } }) { run.s = s - from; run.state = state; tape.update(dt, run, run.s > -200); }, dispose() { tape.mesh.geometry.dispose(); tape.mesh.material.dispose(); } };
}

// ---- all of it ----

// Half a hundredth of the light for every step the eye makes.
const STEP = 0.02;

export function* home(place, q) {
  const { stretch, track, mood } = place, own = native(stretch.map, place.level.bakes), light = Boolean(q.light), { rooms: names, garden: green, inside } = outlookOf(track, stretch, light), things = new Things(place.level), rooms = [], all = [];
  place.range = CLEAR;
  // Its first part, so that whatever it has taken goes back even if it is never finished.
  const iris = { now: null, room: null, want: 1 }, keep = (thing) => { all.push(thing); return thing; };
  place.add({
    *paint(renderer) {
      const job = strokes(renderer);
      // The eye is wide open for a picture, however bright it is where you are now.
      for (;;) { const was = [shared.uEye.value, sunlit.uEye.value]; shared.uEye.value = sunlit.uEye.value = 1; const { done, value } = job.next(); [shared.uEye.value, sunlit.uEye.value] = was; if (done) return; yield value; }
    },
    // What it shares with another stretch may still hang there.
    wear() { for (const thing of all) for (const layer of ['scene', 'under', 'fx']) if (thing[layer]) place.layers[layer].add(thing[layer]); },
    meshes: () => yard?.spare ?? [],
    update,
    dispose() { things.back(); },
  });
  yield;
  const lamp = things.get('light', () => new Light()), backdrop = keep(things.get('backdrop', () => new Backdrop(q)));
  things.get('stuff', () => new Stuff(q));
  yield;
  for (const name of names) { const room = things.get(`room ${name}`, () => new Room(name, own, q)); rooms.push(keep(room)); yield; }
  const sheet = rooms.some((room) => room.art) ? things.get('art', () => new Art(q)) : null;
  if (inside && !light) keep(things.get('shutters', () => new Shutters()));
  yield;
  let yard = null;
  if (green) { yard = keep(things.get('garden', () => new Garden(own, q))); if (!yard.scene) yield* yard.raise(); yield; }
  const band = green ? tape(own, stretch, light) : null; if (band) place.add(band);
  // Only what is new goes up now. The rest hangs in the stretch before and comes over later.
  for (const thing of all) for (const layer of ['scene', 'under', 'fx']) if (thing[layer] && !thing[layer].parent) place.layers[layer].add(thing[layer]);
  yield;
  if (lamp.coming) yield lamp.coming;
  if (sheet?.coming) yield sheet.coming;

  function* strokes(renderer) {
    yield* things.paint(renderer, place);
    place.doing = 'paint mirrors';
    if (!light) yield* mirrors(renderer, backdrop, rooms, yard);
    place.doing = 'paint pond';
    if (yard && !yard.yard.seen && Array.from({ length: Math.ceil((stretch.b - stretch.a) / 60) + 1 }, (_, i) => track.at(Math.min(stretch.b, stretch.a + i * 60), _p).setY(0).distanceTo(POND)).some((far) => far < NEAR)) yield* yard.mirror(renderer, backdrop);
  }

  function update({ dt, time, run, eye, pipeline, q: now }) {
    const { position: at } = eye, here = roomAt(at), deep = at.z < PARLOUR.min[2] - 700, seen = deep || !inside ? ['garden'] : SEEN[here];
    // What came too late.
    if (lamp.strips) for (const step of lamp.paint(pipeline.renderer)) void step;
    if (sheet?.list) for (const step of sheet.photos()) void step;
    for (const room of rooms) room.update(run.time, here, seen.includes(room.name), eye, pipeline);
    if (yard) {
      const { yard: all } = yard, shown = SEEN[here].includes('garden') && !(light && here === 'kitchen');
      if (now !== yard.q) all.setQuality(yard.q = now);
      all.front.visible = deep || !inside; all.root.visible = all.fx.visible = all.land.fx.visible = shown;
      if (shown) all.update(dt, time, run, eye, pipeline);
    }
    backdrop.fade.set(yard?.yard.root.visible ? 1 : 0, here === 'garden' ? 1 : 0);
    // It gets used to a room, slowly when that is dark and quickly when it is bright.
    const want = irisAt(at); iris.now = iris.now === null ? want : iris.now + (want - iris.now) * (dt ? 1 - Math.exp(-dt * (want < iris.now ? 5 : 3)) : 1);
    // On Low the eye works in the shaders: what they write is cut off at white.
    shared.uEye.value = sunlit.uEye.value = light ? iris.now : 1;
  }
  // On High it is how the whole picture is exposed.
  if (!light) place.airAt = (y, s) => { const step = Math.round(Math.log(iris.now ?? irisAt(track.at(s, _p))) / STEP); return { step, mood: () => ({ ...mood, exposure: mood.exposure * Math.exp(step * STEP) }) }; };
}
const _p = new Vector3();

export const homeBrushes = () => [...stuff.painters(), ...air.brushes(), ...paint.brushes()];
