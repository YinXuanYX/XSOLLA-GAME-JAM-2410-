import { boxToward } from './race/logic.js';

export const WAYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };

// Enter, by its place or by its name. The keyboard of an Android phone does not say which key it was, only what it means.
export const isEnter = ({ code, key }) => code === 'Enter' || code === 'NumpadEnter' || key === 'Enter';

// Tells `turn` how many pixels a finger or the mouse has gone sideways on `node`, for as long as it is held.
export function dragged(node, turn) {
  let from = null;
  node.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a, input')) return;
    node.setPointerCapture(e.pointerId);
    from = e.clientX;
  });
  node.addEventListener('pointermove', (e) => { if (from === null) return; turn(e.clientX - from); from = e.clientX; });
  for (const type of ['pointerup', 'pointercancel']) node.addEventListener(type, () => { from = null; });
}

// Where an arrow key leads: the neighbour on the screen, or the first item while none has the focus. Undefined when there is nothing that way.
export function neighbour(items, current, way) {
  const at = items.indexOf(current);
  return items[at < 0 ? 0 : boxToward(items.map((n) => n.getBoundingClientRect()), at, way)];
}
