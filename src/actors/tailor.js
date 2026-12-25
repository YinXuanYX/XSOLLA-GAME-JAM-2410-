import sewing from 'virtual:body-worker';
import { receive } from '../core/made.js';
import { bodyName, bodyOf, sewn } from './bodies.js';

// Bodies take a tenth of a second on a fast computer and most of one on a phone. So a worker makes them, one after the other.
const orders = [];   // { look, key, done, finish }, the first one is being made
let worker = null, broken = false;

function next() {
  const [order] = orders;
  if (!order) return;
  if (broken || sewn(order.look)) return finish();
  try {
    worker ??= Object.assign(new Worker(sewing, { type: 'module' }), {
      onmessage: ({ data }) => { receive(data); bodyOf(orders[0].look); finish(); },
      // Then whoever puts a body on makes it on the page.
      onerror: (e) => { console.warn('bodies are made on the page:', e.message); broken = true; worker = null; finish(); },
    });
    worker.postMessage(order.look);
  } catch { broken = true; finish(); }
}

function finish() {
  orders.shift().finish();
  next();
}

/** Resolves when bodyOf(look) has the body at once. `soon` is for somebody who waits for it: it goes before all the others. */
export function sew({ skin, crest }, soon = false) {
  const look = { skin, crest }, key = bodyName(look);
  if (sewn(look)) return Promise.resolve();
  const known = orders.findIndex((o) => o.key === key);
  if (known === 0 || (known > 0 && !soon)) return orders[known].done;
  const [order] = known > 0 ? orders.splice(known, 1) : [{ look, key }];
  order.done ??= new Promise((finish) => { order.finish = finish; });
  // The first one is with the worker already.
  orders.splice(soon ? Math.min(1, orders.length) : orders.length, 0, order);
  if (orders.length === 1) next();
  return order.done;
}
