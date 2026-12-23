export const SESSION_MS = 180 * 86400000;   // from the last visit

// Rates. `rate` is per second, `burst` is how much may come at once.
export const bucket = ({ rate, burst }, now) => ({ rate, burst, left: burst, at: now });
export function take(b, now) {
  b.left = Math.min(b.burst, b.left + ((now - b.at) / 1000) * b.rate);
  b.at = now;
  if (b.left < 1) return false;
  b.left--;
  return true;
}

// A bucket for each key. The ones nobody used lately make room, or strangers could fill the memory with them.
export class Rates {
  #buckets = new Map();

  constructor(limit, most = 5000) { Object.assign(this, { limit, most }); }

  // 0 when there is room, or the seconds until it is worth asking again.
  wait(key, now) {
    const b = this.#buckets.get(key) ?? bucket(this.limit, now);
    this.#buckets.delete(key);
    this.#buckets.set(key, b);
    if (this.#buckets.size > this.most) this.#buckets.delete(this.#buckets.keys().next().value);
    return take(b, now) ? 0 : Math.ceil((1 - b.left) / b.rate);
  }
}
