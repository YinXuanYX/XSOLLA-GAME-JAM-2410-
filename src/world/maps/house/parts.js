import { BufferGeometry, Sphere, Vector3 } from 'three';

// The most triangles in a part, unless told otherwise, and how long an edge makes a triangle one of the walls.
const MOST = 14000, WIDE = 40;

// Cuts a room into parts that lie together, so that what is out of sight is left out and near things hide far ones. All of
// them share the corners and the index of the room. In its stretch of the index a part has what every preset draws first,
// `userData.main` long, and then the small trim. The walls are one part of their own: few triangles that reach everywhere.
export function cut(room, most = MOST) {
  const at = room.attributes.position.array, from = room.index.array, n = from.length / 3, { main } = room.userData, middle = new Float32Array(n * 3), order = new Uint32Array(n), spare = new Uint32Array(n), index = new from.constructor(n * 3), parts = [];
  let few = 0, many = n;
  for (let t = 0; t < n; t++) {
    const a = from[t * 3] * 3, b = from[t * 3 + 1] * 3, c = from[t * 3 + 2] * 3; let ab = 0, bc = 0, ca = 0;
    for (let k = 0; k < 3; k++) { const x = at[a + k], y = at[b + k], z = at[c + k]; middle[t * 3 + k] = (x + y + z) / 3; ab += (x - y) * (x - y); bc += (y - z) * (y - z); ca += (z - x) * (z - x); }
    if (Math.max(ab, bc, ca) > WIDE * WIDE) order[--many] = t; else order[few++] = t;
  }
  const split = (start, end, walls) => {
    const low = [Infinity, Infinity, Infinity], top = [-Infinity, -Infinity, -Infinity];
    for (let i = start; i < end; i++) for (let k = 0; k < 3; k++) { const v = middle[order[i] * 3 + k]; if (v < low[k]) low[k] = v; if (v > top[k]) top[k] = v; }
    const heart = low.map((v, k) => (v + top[k]) / 2), size = top.map((v, k) => v - low[k]), k = size.indexOf(Math.max(...size)), whole = walls || end - start <= most;
    // Those that belong first keep their order in front, the others keep theirs behind them.
    let put = start, left = 0;
    for (let i = start; i < end; i++) { const t = order[i]; if (whole ? t * 3 < main : middle[t * 3 + k] < heart[k]) order[put++] = t; else spare[left++] = t; }
    order.set(spare.subarray(0, left), put);
    if (!whole) { split(start, put); split(put, end); return; }
    let far = 0;
    for (let i = start; i < end; i++) for (let j = 0; j < 3; j++) { const c = index[i * 3 + j] = from[order[i] * 3 + j], x = at[c * 3] - heart[0], y = at[c * 3 + 1] - heart[1], z = at[c * 3 + 2] - heart[2]; far = Math.max(far, x * x + y * y + z * z); }
    const g = new BufferGeometry();
    g.attributes = room.attributes; g.index = room.index; g.boundingSphere = new Sphere(new Vector3(...heart), Math.sqrt(far));
    g.userData = { start: start * 3, main: (put - start) * 3, all: (end - start) * 3 };
    parts.push(g);
  };
  if (few) split(0, few, false);
  if (few < n) split(few, n, true);
  room.index.array = index;
  return parts;
}
