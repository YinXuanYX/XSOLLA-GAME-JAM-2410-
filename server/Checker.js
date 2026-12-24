import { Worker } from 'node:worker_threads';

// Checks flights in a thread of its own. Building the course of a chase and flying along it keeps a small server busy for up
// to 0.2 s, and every race stands still for as long as the thread they run in is busy.
export class Checker {
  #desk = null;

  // Resolves to why a flight cannot be true, or to null. `judge` in referee.js says what the reasons are.
  check(course, flight) {
    const { thread, waiting } = this.#desk ??= this.#open(), n = waiting.last = (waiting.last ?? 0) + 1;
    thread.ref();
    return new Promise((resolve, reject) => {
      waiting.set(n, { resolve, reject });
      thread.postMessage({ n, course, flight });
    });
  }

  // It starts with the first flight. If it ever breaks, whoever waits hears of it and the next flight starts a new one.
  #open() {
    const waiting = new Map(), thread = new Worker(new URL('./checking.js', import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 192, maxYoungGenerationSizeMb: 8 } }), desk = { thread, waiting };
    const over = (error) => {
      if (this.#desk === desk) this.#desk = null;
      for (const { reject } of waiting.values()) reject(error);
      waiting.clear();
    };
    thread.on('message', ({ n, why, error }) => {
      const { resolve, reject } = waiting.get(n);
      waiting.delete(n);
      if (!waiting.size) thread.unref();
      if (error) reject(error); else resolve(why);
    });
    thread.on('error', over);
    thread.on('exit', () => over(new Error('the thread that checks flights is gone')));
    return desk;
  }

  close() { return this.#desk?.thread.terminate(); }
}
