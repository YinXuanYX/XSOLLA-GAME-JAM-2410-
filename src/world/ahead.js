import { names, packed, receive } from '../core/made.js';
import maker from 'virtual:map-worker';
import baked from './bakes.js';

// What every map is painted with. The first worker makes it for the page, and every later one gets it from the one before.
const SHARED = ['detail', 'slopes', 'clouds', 'plants', 'leaves', 'needles'], PATIENCE = 8000;
const here = new Set();
// Low draws other shapes than the rest.
const keyOf = (id, quality, chase = false) => `${chase ? 'chase ' : ''}${id} ${quality.light}`;
let worker = null, job = null;
const waiting = new Set();   // who waits for something shared

// Starts the worker. Doing it before a map is picked saves a phone more than a second then. More workers do not help: a
// phone puts them on its slow cores, where three together took longer than one. The one `before` it hands it what every map
// is painted with. Copying that would hold up the page.
export function hire(before = null) {
  if (worker) return;
  const fresh = worker = new Worker(maker, { type: 'module' });
  worker.onmessage = ({ data }) => {
    if (fresh !== worker) return;
    if (!data.shared) return job?.land(data);
    receive(data.shared);
    for (const look of waiting) look();
  };
  // If it breaks before it has a map to make, the next map starts a new one and hears about it.
  worker.onerror = worker.onmessageerror = (event) => {
    if (fresh !== worker) return;
    if (job) job.fallback(event);
    else { fresh.terminate(); worker = null; }
    for (const look of waiting) look(true);
  };
  if (before) {
    const { port1, port2 } = new MessageChannel();
    before.postMessage({ heir: port1, only: SHARED }, [port1]);
    worker.postMessage({ from: port2 }, [port2]);
  } else {
    const have = names();
    worker.postMessage({ start: packed({ only: SHARED }).things, lacks: SHARED.filter((name) => !have.includes(name)) });
  }
}

// Resolves once the page has these shared things, or when it had better make them itself.
export function shared(wanted) {
  return new Promise((done) => {
    const look = (give) => { if (give || wanted.every((name) => names().includes(name))) { clearTimeout(timer); waiting.delete(look); done(); } };
    const timer = setTimeout(look, PATIENCE, true);
    waiting.add(look);
    try { hire(); look(); } catch { look(true); }
  });
}

// The page has built map `id` itself, so there is nothing left to make.
export const opened = (id, quality) => here.add(keyOf(id, quality));

// Has a worker make map `id`, so opening it is quick and the page never stands still for it. Resolves when the map can be
// opened, also when the worker fails, because then the game makes the map itself. Asking for another map drops this one.
// With `chase` it is only what a chase shows of that map.
export function ahead(id, quality, chase = false) {
  const key = keyOf(id, quality, chase);
  if (here.has(key)) return Promise.resolve();
  if (job?.key === key) return job.done;
  if (job) { worker.terminate(); worker = null; job.end(); }
  const mine = job = { key };
  mine.done = new Promise((resolve) => {
    mine.end = () => { clearTimeout(mine.timer); if (job === mine) job = null; resolve(); };
    const fallback = mine.fallback = (e) => {
      if (job !== mine) return;
      console.warn(`map ${id} is made on the page:`, e.message);
      worker?.terminate();
      worker = null;
      mine.end();
    };
    mine.land = (data) => {
      try { receive(data); here.add(key); mine.end(); } catch (e) { return fallback(e); }
      // Whatever it sent is gone over there, but the game's code in it still counts on that. So a worker makes one map only,
      // and the next one comes up while there is time.
      const before = worker;
      worker = null;
      try { hire(before); } catch { before.terminate(); }
    };
    try {
      hire();
      mine.timer = setTimeout(() => fallback(new Error('map worker timed out')), 30000);
      worker.postMessage({ id, quality, line: baked[id], have: names(), chase });
    } catch (e) { fallback(e); }
  });
  return mine.done;
}
