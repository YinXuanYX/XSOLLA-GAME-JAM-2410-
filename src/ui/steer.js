import { boxToward } from './race/logic.js';

export const WAYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down' };

// Where an arrow key leads: the neighbour on the screen, or the first item while none has the focus. Undefined when there is nothing that way.
export function neighbour(items, current, way) {
  const at = items.indexOf(current);
  return items[at < 0 ? 0 : boxToward(items.map((n) => n.getBoundingClientRect()), at, way)];
}
