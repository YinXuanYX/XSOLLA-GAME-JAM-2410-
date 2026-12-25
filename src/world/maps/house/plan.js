// The house, and how big things in it are. One metre of the real house is 80 of ours, so a racer is two centimetres tall.
export const METRE = 80;

// Late sun from ahead and to the right. Azimuth 0 is straight ahead at the start, positive to the right.
const A = (35 * Math.PI) / 180, E = (28 * Math.PI) / 180;
export const SUN = [Math.sin(A) * Math.cos(E), Math.sin(E), -Math.cos(A) * Math.cos(E)];

// Rooms as boxes from `min` to `max`. Upstairs is one long loft with a slanted roof, open to the stairs at its far end.
export const UP = 240, CEILING = 216, HIGH = 250;
export const LOFT = { min: [-230, UP, -1010], max: [230, UP + 210, 130], knee: 100, flat: 110 };
// The hole in the loft's floor, and the flight of stairs in it: sixteen steps, 15 up and 18 along.
export const WELL = { x: 66, from: -562, to: -1010 };
export const STEP = { count: 16, rise: UP / 16, run: 18 };
export const FOOT = WELL.from - STEP.run * (STEP.count - 1);
export const HALL = { min: [-640, 0, -1010], max: [100, CEILING, -870] };
export const KITCHEN = { min: [-760, 0, -1440], max: [-380, CEILING, -1030] };
export const PARLOUR = { min: [-1200, 0, -2060], max: [-400, HIGH, -1460] };
export const GROUND = -14;
// A lamp like a star hangs on a long chain over the stairs, and a table for the birds stands at the edge of the terrace.
export const STAR = { x: -24, y: UP + 46, z: -704 }, PERCH = { x: -790, z: -2430 };

// Ways through the walls: where along the wall, how wide and how high.
export const DOORS = { kitchen: { x: -565, w: 128, h: 186 }, arch: { x: -560, w: 190, h: 194 }, garden: { x: -890, w: 184, h: 206 } };

// Which room a point is in, what can be seen from there, and how far the eye opens in it.
export const roomAt = (p) => (p.y > UP - 4 && p.z > WELL.from ? 'loft' : p.z > HALL.max[2] ? 'stairs' : p.z > KITCHEN.max[2] + 20 ? 'hall' : p.z > PARLOUR.max[2] + 10 ? 'kitchen' : p.z > PARLOUR.min[2] - 20 ? 'parlour' : 'garden');
export const SEEN = { loft: ['loft', 'stairs', 'hall'], stairs: ['loft', 'stairs', 'hall', 'kitchen'], hall: ['loft', 'stairs', 'hall', 'kitchen', 'parlour'], kitchen: ['hall', 'kitchen', 'parlour', 'garden'], parlour: ['hall', 'kitchen', 'parlour', 'garden'], garden: ['hall', 'kitchen', 'parlour', 'garden'] };
export const IRIS = { loft: 1, stairs: 1.04, hall: 1.18, kitchen: 1.34, parlour: 1.36, garden: 0.42 };
// It gets used to the light outside on the way to the garden door: 0 in the parlour, 1 out on the terrace.
export const doorAt = (p) => Math.min(1, Math.max(0, (PARLOUR.min[2] + 90 - p.z) / 110));
export const irisAt = (p) => { const here = roomAt(p); return here === 'parlour' ? IRIS.parlour + (IRIS.garden - IRIS.parlour) * doorAt(p) : IRIS[here]; };

// Glass. `at` is the middle of the pane, `w` its width, `h` its height, `face` the way out through it. `x` and `y` say how
// many panes it is cut into. Light comes in through every one of them, so the light baker and the beams read this list.
const slope = Math.hypot(LOFT.max[0] - LOFT.flat, 210 - LOFT.knee);
export const ROOF = [(210 - LOFT.knee) / slope, (LOFT.max[0] - LOFT.flat) / slope, 0];
const skylight = (z) => ({ room: 'loft', kind: 'roof', at: [170, UP + 155, z], w: 66, h: 98, face: ROOF, x: 1, y: 2 });
const north = (room, x, y, w, h, o = {}) => ({ room, kind: 'sash', at: [x, y, { hall: HALL, parlour: PARLOUR }[room].min[2]], w, h, face: [0, 0, -1], x: 2, y: 3, ...o });
const east = (room, z, y, w, h, o = {}) => ({ room, kind: 'sash', at: [{ kitchen: KITCHEN, parlour: PARLOUR }[room].max[0], y, z], w, h, face: [1, 0, 0], x: 2, y: 2, ...o });
export const WINDOWS = [
  skylight(10), skylight(-150), skylight(-310), skylight(-470), skylight(-700), skylight(-860),
  { room: 'loft', kind: 'stained', at: [0, 256, LOFT.min[2]], w: 104, h: 340, face: [0, 0, -1], x: 5, y: 11 },
  north('hall', -196, 128, 44, 104), north('hall', -356, 128, 44, 104),
  east('kitchen', -1130, 132, 92, 92, { x: 3 }), east('kitchen', -1310, 132, 92, 92, { x: 3 }),
  north('parlour', -620, 122, 112, 196, { x: 3, y: 5 }), north('parlour', -1108, 122, 100, 196, { x: 3, y: 5 }),
];
// The garden door stands wide open, so it lets in light but has no glass.
export const OPEN = [{ room: 'parlour', kind: 'door', at: [DOORS.garden.x, DOORS.garden.h / 2, PARLOUR.min[2]], w: DOORS.garden.w, h: DOORS.garden.h, face: [0, 0, -1], x: 1, y: 1 }];

// What everyone stands on at the start: the lid of the toy chest.
export const CHEST = { x: 0, z: 44, w: 96, d: 58, top: UP + 56 };
export const TABLE = { x: -560, z: -1238, w: 84, d: 186, top: 60 };
// It stands at the far end of the breakfast table and throws out toast.
export const TOASTER = { x: -536, y: 60.4, z: -1303 };
// The grand piano, keys towards us. `rim` is the height of its case.
export const PIANO = { x: -896, front: -1702, w: 134, long: 226, keys: 58, rim: 80, strings: 71 };
