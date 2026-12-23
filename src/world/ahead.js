import { names, packed, receive } from '../core/made.js';

// What every map is painted with. The page has it from the start, so the worker need not work it out again.
const SHARED = ['detail'];
const here = new Set();
let worker = null, job = null;

function hire() {
  worker = new Worker(new URL('./maker.js', import.meta.url), { type: 'module' });
  return packed({ only: SHARED }).things;
}

// Has a worker make map `id`, so opening it is quick and the page never stands still for it. Resolves when the map can be
// opened, also when the worker fails, because then the game makes the map itself. Asking for another map drops this one.
export function ahead(id, quality) {
  // Low draws other shapes than the rest.
  const key = `${id} ${quality.light}`;
  if (here.has(key)) return Promise.resolve();
  if (job?.key === key) return job.done;
  if (job) { worker.terminate(); worker = null; job.end(); }
  const mine = job = { key };
  mine.done = new Promise((resolve) => {
    mine.end = () => { if (job === mine) job = null; resolve(); };
    try {
      const start = worker ? null : hire();
      worker.onmessage = ({ data }) => { receive(data); here.add(key); mine.end(); };
      worker.onerror = (e) => { console.warn(`map ${id} is made on the page:`, e.message); worker.terminate(); worker = null; mine.end(); };
      worker.postMessage({ id, quality, have: names(), start });
    } catch { mine.end(); }
  });
  return mine.done;
}
