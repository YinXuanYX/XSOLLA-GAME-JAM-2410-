import { MOTION, PATH, VERSION, packMotion, unpackMotion } from './protocol.js';

const SEAT = 'soar.seat';
const RETRY = [400, 800, 1500, 2500, 4000, 5000, 5000];
const PINGS = { burst: 6, every: 150, idle: 1500, keep: 14 };
const SILENCE = 4500;      // pings are answered three times in this long, so by then the line is dead
const local = () => performance.timeOrigin + performance.now();

const seat = {
  read() { try { return sessionStorage.getItem(SEAT); } catch { return null; } },
  write(token) { try { token ? sessionStorage.setItem(SEAT, token) : sessionStorage.removeItem(SEAT); } catch { /* private mode: a drop then loses the seat */ } },
};

// The address never comes from the link in production: whoever answers there gets to talk to the page.
export function raceUrl() {
  const set = (import.meta.env?.DEV && new URLSearchParams(location.search).get('server')) || import.meta.env?.VITE_RACE_SERVER;
  return set || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${PATH}`;
}

// The socket to the race server. It keeps the seat across drops and knows the server's clock.
// onMessage(message), onMotion(snapshots), onState('connecting' | 'online' | 'offline')
export class Link {
  constructor({ url = raceUrl(), onMessage, onMotion, onState }) {
    Object.assign(this, { url, onMessage, onMotion, onState });
    this.state = 'offline';
    this.wanted = false;
    this.offset = 0;
    this.samples = [];
    this.queue = [];
  }

  // Server time in milliseconds.
  now() { return local() + this.offset; }

  open(profile) {
    this.profile = profile;
    if (this.wanted) return;
    this.wanted = true;
    this.tries = 0;
    this.#dial();
  }

  close() {
    this.wanted = false;
    clearTimeout(this.timer);
    clearInterval(this.pinger);
    seat.write(null);
    this.queue.length = 0;
    this.socket?.close(1000);
    this.socket = null;
    this.#become('offline');
  }

  // Calls again in the same seat. The server learns who somebody is when they call, so whoever has signed in since has to.
  redial() { if (this.state === 'online') this.#redial(); }

  // A socket that is closing drops what it is given without a word, a moment before the page is told.
  get #up() { return this.state === 'online' && !(this.socket.readyState > 1); }

  // Whatever cannot be sent now goes out as soon as there is a line again.
  send(type, data = {}) {
    if (this.#up) this.socket.send(JSON.stringify({ type, ...data }));
    else if (this.wanted) this.queue.push([type, data]);
  }

  move(snap) {
    if (this.#up && this.socket.bufferedAmount < 4096) this.socket.send(packMotion(MOTION.up, [snap]));
  }

  #become(state) {
    if (state === this.state) return;
    this.state = state;
    this.onState?.(state);
  }

  #dial() {
    this.#become('connecting');
    const socket = this.socket = new WebSocket(this.url);
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => socket.send(JSON.stringify({ type: 'hello', v: VERSION, token: seat.read() ?? undefined, ...this.profile }));
    socket.onmessage = ({ data }) => {
      if (socket !== this.socket) return;
      this.heardAt = local();
      if (typeof data !== 'string') { const snaps = unpackMotion(data, MOTION.down); if (snaps) this.onMotion(snaps); return; }
      const message = JSON.parse(data);
      if (message.type === 'pong') return this.#clock(message);
      if (message.type === 'welcome') this.#welcome(message);
      this.onMessage(message);
    };
    socket.onclose = () => {
      if (socket !== this.socket) return;
      clearInterval(this.pinger);
      if (!this.wanted) return;
      if (this.tries >= RETRY.length) { this.wanted = false; this.queue.length = 0; return this.#become('offline'); }
      this.#become('connecting');
      this.timer = setTimeout(() => this.#dial(), RETRY[this.tries++]);
    };
  }

  #redial() {
    clearInterval(this.pinger);
    this.socket.onclose = null;
    this.socket.close();
    this.#dial();
  }

  #welcome({ token }) {
    seat.write(token);
    this.tries = 0;
    this.samples.length = 0;
    this.#become('online');
    for (const [type, data] of this.queue.splice(0)) this.send(type, data);
    let sent = 0;
    this.heardAt = local();
    // A phone that changes networks leaves a socket that looks open and says nothing.
    const ping = () => {
      if (local() - this.heardAt > SILENCE) return this.#redial();
      if (this.#up) this.send('ping', { t: local() });
    };
    clearInterval(this.pinger);
    ping();
    this.pinger = setInterval(() => {
      if (++sent === PINGS.burst) { clearInterval(this.pinger); this.pinger = setInterval(ping, PINGS.idle); }
      ping();
    }, PINGS.every);
  }

  // The quickest round trip gives the best reading of the server's clock.
  #clock({ t, now }) {
    const at = local(), trip = at - t;
    if (!(trip >= 0 && trip < 10000)) return;
    this.samples.push({ trip, offset: now - (t + at) / 2 });
    if (this.samples.length > PINGS.keep) this.samples.shift();
    const best = this.samples.reduce((a, b) => (b.trip < a.trip ? b : a));
    const off = best.offset - this.offset;
    this.offset += Math.abs(off) > 80 || this.samples.length < 4 ? off : off * 0.25;
    this.trip = best.trip;
  }
}
