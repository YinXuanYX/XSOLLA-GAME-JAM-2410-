import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';

// Shapes, pictures and tables that take long to work out and come out the same every time, by name. A worker makes the
// ones of a map before the player gets there (maker.js) and hands them over here. What is missing is made on the spot.
const store = new Map();

export function made(name, build) {
  if (!store.has(name)) store.set(name, build());
  const thing = store.get(name);
  if (thing instanceof Sent) store.set(name, thing.unpack());
  return store.get(name);
}

// What a worker sent, still packed. All of it at once would hold the page up, so each thing is unpacked when it is wanted.
class Sent { constructor(unpack) { this.unpack = unpack; } }

const MATHS = ['Vector2', 'Vector3', 'Vector4', 'Quaternion', 'Matrix3', 'Matrix4', 'Box2', 'Box3', 'Color'];
const TEXTURE = ['format', 'type', 'internalFormat', 'colorSpace', 'wrapS', 'wrapT', 'wrapR', 'minFilter', 'magFilter', 'generateMipmaps', 'anisotropy', 'flipY', 'unpackAlignment', 'premultiplyAlpha', 'name'];
const GEOMETRY = ['name', 'attributes', 'index', 'groups', 'drawRange', 'boundingSphere', 'boundingBox', 'userData', 'reduced'];
const pick = (from, keys) => Object.fromEntries(keys.filter((key) => from[key] !== undefined).map((key) => [key, from[key]]));

// Turns three's objects into plain ones that can travel between threads. Anything met twice stays one thing.
// Things that only live on one side, like materials and functions, make it give up.
function flatten(value, seen, buffers) {
  if (value === null || typeof value !== 'object') {
    if (typeof value === 'function' || typeof value === 'symbol') throw new TypeError('cannot travel');
    return value;
  }
  if (seen.has(value)) return seen.get(value);
  const keep = (out) => { seen.set(value, out); return out; }, inner = (v) => flatten(v, seen, buffers);
  const fill = (out, from) => { for (const [key, v] of Object.entries(from)) out[key] = inner(v); return out; };
  if (ArrayBuffer.isView(value)) { buffers.add(value.buffer); return keep(value); }
  if (Array.isArray(value)) { const out = keep([]); for (const v of value) out.push(inner(v)); return out; }
  if (value instanceof Map) { const out = keep(new Map()); for (const [k, v] of value) out.set(inner(k), inner(v)); return out; }
  if (value instanceof Set) { const out = keep(new Set()); for (const v of value) out.add(inner(v)); return out; }
  if (value.isBufferGeometry) return fill(keep({ $: 'geometry' }), pick(value, [...GEOMETRY, 'instanceCount']));
  if (value.isBufferAttribute) return fill(keep({ $: 'attribute', each: value.isInstancedBufferAttribute ? value.meshPerAttribute : 0 }), pick(value, ['array', 'itemSize', 'normalized', 'usage', 'full', 'bounds']));
  const texture = ['DataTexture', 'Data3DTexture', 'DataArrayTexture'].find((name) => value[`is${name}`]);
  if (texture) return fill(keep({ $: 'texture', kind: texture }), { image: { ...value.image }, ...pick(value, TEXTURE) });
  if (value._roots) return fill(keep({ $: 'bvh' }), { geometry: value.geometry, roots: value._roots.map((root) => new Uint8Array(root)) });
  const maths = MATHS.find((name) => value[`is${name}`]) ?? (value.radius !== undefined && value.center?.isVector3 ? 'Sphere' : null);
  if (maths) return fill(keep({ $: maths }), value);
  if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) throw new TypeError(`${value.constructor.name} cannot travel`);
  return fill(keep({}), value);
}

// The memory behind everything in `value`, which must not go along when `value` stays.
function hold(value, seen, kept) {
  if (value === null || typeof value !== 'object' || seen.has(value)) return;
  seen.add(value);
  if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) { kept.add(value.buffer ?? value); return; }
  for (const v of value instanceof Map || value instanceof Set ? [...value].flat() : Object.values(value)) hold(v, seen, kept);
}

function raise(value, seen) {
  if (value === null || typeof value !== 'object' || ArrayBuffer.isView(value)) return value;
  if (seen.has(value)) return seen.get(value);
  const keep = (out) => { seen.set(value, out); return out; }, inner = (v) => raise(v, seen);
  const fill = (out, from) => { for (const [key, v] of Object.entries(from)) if (key !== '$') out[key] = inner(v); return out; };
  if (Array.isArray(value)) { const out = keep([]); for (const v of value) out.push(inner(v)); return out; }
  if (value instanceof Map) { const out = keep(new Map()); for (const [k, v] of value) out.set(inner(k), inner(v)); return out; }
  if (value instanceof Set) { const out = keep(new Set()); for (const v of value) out.add(inner(v)); return out; }
  switch (value.$) {
    case undefined: return fill(keep({}), value);
    case 'geometry': return fill(keep(value.instanceCount === undefined ? new THREE.BufferGeometry() : new THREE.InstancedBufferGeometry()), value);
    case 'attribute': {
      const { $, array, itemSize, normalized, each, ...rest } = value;
      return fill(keep(each ? new THREE.InstancedBufferAttribute(array, itemSize, normalized, each) : new THREE.BufferAttribute(array, itemSize, normalized)), rest);
    }
    case 'texture': {
      const { kind, ...rest } = value;
      return Object.assign(fill(keep(new THREE[kind]()), rest), { needsUpdate: true });
    }
    case 'bvh': {
      const geometry = inner(value.geometry);
      return keep(MeshBVH.deserialize({ roots: value.roots.map((root) => root.buffer), index: geometry.index.array }, geometry, { setIndex: false }));
    }
    default: return fill(keep(new THREE[value.$]()), value);
  }
}

// Packs things for `postMessage(things, buffers)`: the ones in `only`, or all but the ones in `skip`. The buffers go along,
// so what was sent is forgotten here. Those in `only` can also be sent without their buffers, as copies, so they stay.
// `stuck` hears of what cannot travel.
export function packed({ only = null, skip = [], stuck = () => {} } = {}) {
  const seen = new Map(), buffers = new Set(), kept = new Set(), held = new Set(), things = [];
  for (const name of [...store.keys()]) {
    const value = made(name);
    if (only ? !only.includes(name) : skip.includes(name)) { if (!only) hold(value, held, kept); continue; }
    const before = seen.size;
    try { things.push([name, flatten(value, seen, buffers)]); } catch (error) {
      if (!(error instanceof TypeError)) throw error;
      stuck(name, error.message);
      hold(value, held, kept);
      // It leaves nothing half done behind, or the next thing would share a part that never travels.
      let i = 0;
      for (const key of seen.keys()) if (i++ >= before) seen.delete(key);
    }
  }
  if (only) return { things, buffers: [...buffers] };
  for (const [name] of things) store.delete(name);
  return { things, buffers: [...buffers].filter((b) => b instanceof ArrayBuffer && !kept.has(b)) };
}

export function receive(things) {
  const seen = new Map();
  for (const [name, value] of things) if (!store.has(name)) store.set(name, new Sent(() => raise(value, seen)));
}

export const names = () => [...store.keys()];

// Some pictures are only made when something is first drawn with them. A worker never draws, so it asks for those of a mesh.
export function ask({ material }) {
  for (const m of [material].flat()) for (const u of Object.values({ ...m?.uniforms, ...m?.userData.own })) void u?.value;
}

// Lets go of everything whose name passes.
export const forget = (test) => { for (const name of [...store.keys()]) if (test(name)) store.delete(name); };
