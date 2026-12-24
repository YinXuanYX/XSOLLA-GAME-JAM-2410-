// Where the touch controls sit. A place counts from the nearest safe edge, so a corner stays a corner on every screen.
// touch: hold = down while a finger is on it, press = fires on landing, tap = fires on lifting inside.
// race: only there in a race.
export const CONTROLS = {
  left: { label: 'Left hook', width: 104, height: 104, touch: 'hold' },
  right: { label: 'Right hook', width: 104, height: 104, touch: 'hold' },
  stick: { label: 'Steering stick', width: 116, height: 116, touch: 'stick', optional: true },
  burst: { label: 'Burst', width: 78, height: 78, touch: 'press' },
  item: { label: 'Race item', width: 68, height: 68, touch: 'press', race: true },
  pause: { label: 'Pause', width: 46, height: 46, touch: 'tap' },
  restart: { label: 'Restart', width: 46, height: 46, touch: 'tap', optional: true },
  gate: { label: 'Last gate', width: 46, height: 46, touch: 'tap', optional: true },
  flow: { label: 'Flow', width: 150, height: 44, readout: true, optional: true },
  speed: { label: 'Speed', width: 150, height: 48, readout: true, optional: true },
};
export const SIZE = { min: 0.5, max: 2 };
const FAR = 4000;
const SLOP = 1.15;
const FINGER = 22;

const at = (x, y, size = 1) => ({ x, y, size });
const wide = { pause: at(-34, 32), restart: at(-88, 32), gate: at(-142, 32), speed: at(70, 23, 0.82), flow: at(70, 62, 0.82) };
const tall = { pause: at(-30, 30), restart: at(-30, 84), gate: at(-30, 138), speed: at(83, 112), flow: at(83, 160) };
const corners = { left: at(68, -66), right: at(-68, -66) };

const standard = { ...corners, stick: at(72, -180), burst: at(-68, -170), item: at(-157, -152) };
const lefty = { ...corners, stick: at(-72, -180), burst: at(68, -170), item: at(157, -152) };
const low = { right: corners.right, burst: standard.burst, item: standard.item, stick: at(74, -72) };
export const PRESETS = {
  standard: { landscape: { ...standard, ...wide }, portrait: { ...standard, ...tall } },
  stick: { landscape: { ...low, left: at(190, -112), ...wide }, portrait: { ...low, left: at(92, -192), ...tall } },
  lefty: { landscape: { ...lefty, ...wide }, portrait: { ...lefty, ...tall } },
};

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const number = (v, fallback, min, max) => (Number.isFinite(v) ? clamp(v, min, max) : fallback);

export const orientationOf = (w, h) => (w >= h ? 'landscape' : 'portrait');

export function normalise(saved) {
  return Object.fromEntries(Object.entries(PRESETS.standard).map(([way, fallback]) => [way,
    Object.fromEntries(Object.keys(CONTROLS).map((id) => {
      const place = saved?.[way]?.[id], base = fallback[id];
      return [id, {
        x: number(place?.x, base.x, -FAR, FAR),
        y: number(place?.y, base.y, -FAR, FAR),
        size: number(place?.size, base.size, SIZE.min, SIZE.max),
        ...(CONTROLS[id].optional && place?.hidden === true ? { hidden: true } : {}),
      }];
    })),
  ]));
}

const inside = (v, length, size) => clamp(v < 0 ? length + v : v, Math.min(size, length) / 2, length - Math.min(size, length) / 2);

export function resolve(id, place, w, h) {
  const width = CONTROLS[id].width * place.size, height = CONTROLS[id].height * place.size;
  return { x: inside(place.x, w, width), y: inside(place.y, h, height), width, height };
}

export const anchor = (x, y, w, h) => ({ x: x > w / 2 ? x - w : x, y: y > h / 2 ? y - h : y });

export function nearest(ids, layout, w, h, x, y) {
  let best = null, least = 1;
  for (const id of ids) {
    const box = resolve(id, layout[id], w, h);
    const reach = (size) => Math.max(FINGER, size / 2 * SLOP);
    const d = Math.hypot((x - box.x) / reach(box.width), (y - box.y) / reach(box.height));
    if (d <= least) { least = d; best = id; }
  }
  return best;
}

// mode: 'solo', 'race', 'bare' or 'watch'. A bare race has no items. A race cannot restart, so there Restart holds the emotes and stays even when hidden.
export function usable(id, { hidden }, mode = 'solo') {
  if (mode === 'watch') return id === 'pause' || id === 'restart';
  if (mode === 'bare' && id === 'item') return false;
  if (mode === 'race' || mode === 'bare') return id === 'restart' || !hidden;
  return !hidden && !CONTROLS[id].race;
}

const TOUCHABLE = Object.keys(CONTROLS).filter((id) => !CONTROLS[id].readout);
export const hit = (layout, w, h, x, y, mode) => nearest(TOUCHABLE.filter((id) => usable(id, layout[id], mode)), layout, w, h, x, y);
