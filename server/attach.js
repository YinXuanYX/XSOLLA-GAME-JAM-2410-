import { WebSocketServer } from 'ws';
import { PATH, TICK_HZ } from '../src/net/protocol.js';
import { Hub } from './Hub.js';
import { Levels } from './levels.js';

const MAX_BYTES = 1024;           // the largest honest message is a hello
const BEAT_MS = 5000, DEAF_MS = 16000;
const LOCAL = /^(::1|127\.\d+\.\d+\.\d+)$/;

const plain = (address) => String(address ?? '').replace(/^::ffff:/, '');

// Who is calling. Only a proxy on this machine is believed about it. One IPv6 customer owns a whole /64.
export function addressOf(req) {
  let address = plain(req.socket.remoteAddress);
  if (LOCAL.test(address)) address = plain(String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim()) || address;
  if (!address.includes(':')) return address;
  const [head, tail] = address.split('::'), front = head ? head.split(':') : [], back = tail ? tail.split(':') : [];
  return [...front, ...(tail === undefined ? [] : Array(Math.max(0, 8 - front.length - back.length)).fill('0')), ...back].slice(0, 4).join(':');
}

// `origins`: a comma list like "https://play.example.com", "*" for anyone, or empty for the site the server is on.
// Programs that are not browsers send no Origin and could write any, so a missing one is let in.
export function originAllowed(req, origins) {
  const { origin, host } = req.headers;
  if (!origin || origins === '*') return true;
  if (origins) return origins.split(',').some((o) => o.trim() === origin);
  try {
    const page = new URL(origin), here = new URL(`http://${host}`), local = (name) => name === 'localhost' || LOCAL.test(name);
    return page.host === here.host || page.hostname === here.hostname || (local(page.hostname) && local(here.hostname));
  } catch { return false; }
}

// Adds the race server to an http server. `accounts` knows who a signed-in player is and keeps the ratings, and without it
// there is no Ranked. `now`, `phases`, `limits` and `levels` are there for tests.
export function attachRace(httpServer, { path = PATH, log = console.log, origins = process.env.RACE_ORIGINS ?? '', accounts = null, levels = new Levels({ log }), now, phases, limits } = {}) {
  const hub = new Hub({ levels, log, now, phases, limits, store: accounts?.store ?? null });
  // The API asks it where friends are, and tells it when somebody becomes one.
  if (accounts) accounts.social = hub.social;
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false, clientTracking: false, maxPayload: MAX_BYTES });
  const beats = new Map();

  const refuse = (socket, status) => socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);

  // The same address has two doors: one to race, and with ?social=<version> one that only brings news of friends.
  function upgrade(req, socket, head) {
    const [at, query] = String(req.url).split('?'), version = new URLSearchParams(query).get('social');
    if (at !== path) {
      if (httpServer.listenerCount('upgrade') === 1) socket.destroy(); // nobody else will answer it
      return;
    }
    socket.on('error', () => socket.destroy());
    if (!originAllowed(req, origins)) return refuse(socket, '403 Forbidden');
    const address = addressOf(req), door = version === null ? hub : hub.social;
    if (!door) return refuse(socket, '404 Not Found');
    if (!door.admits(address)) return refuse(socket, '429 Too Many Requests');
    wss.handleUpgrade(req, socket, head, (ws) => welcome(ws, address, accounts?.caller(req) ?? null, door, Number(version)));
  }

  function welcome(ws, address, account, door, version) {
    ws.on('error', () => ws.terminate());
    const client = door.open({
      get bufferedAmount() { return ws.bufferedAmount; },
      send: (data) => { if (ws.readyState === ws.OPEN) ws.send(data); },
      close: (code) => ws.close(code),
      kill: () => ws.terminate(),
    }, address, account, version);
    const heard = () => beats.set(ws, performance.now());
    heard();
    ws.on('pong', heard);
    ws.on('close', () => beats.delete(ws));
    if (!client) return;   // hung up on already
    ws.on('message', (data, binary) => { heard(); door.receive(client, data, binary); });
    ws.on('close', (code) => door.close(client, code === 1000));
  }

  const beat = setInterval(() => {
    for (const [ws, at] of beats) {
      if (performance.now() - at > DEAF_MS) ws.terminate();
      else if (ws.readyState === ws.OPEN) ws.ping();
    }
  }, BEAT_MS);

  // setInterval drifts by the timer's grain, which on some systems costs a fifth of the ticks.
  const every = 1000 / TICK_HZ;
  let due = performance.now() + every, timer = setTimeout(run, every);
  function run() {
    hub.tick();
    due = Math.max(due + every, performance.now() - every);
    timer = setTimeout(run, Math.max(0, due - performance.now()));
    timer.unref();
  }
  beat.unref();
  timer.unref();

  function close() {
    httpServer.off('upgrade', upgrade);
    clearInterval(beat);
    clearTimeout(timer);
    hub.stop();
    for (const ws of beats.keys()) setTimeout(() => ws.terminate(), 500).unref();
  }

  httpServer.on('upgrade', upgrade);
  httpServer.once('close', () => { clearInterval(beat); clearTimeout(timer); });
  return { hub, close };
}
