// PORT=8821 npm run race, then: node tests/break/flood.mjs. One address, 20 sockets, junk that is never cut off.
// Prints how even the server's clock is for somebody else. An idle server answers in 1 or 2 ms.
import WebSocket from 'ws';
import { Worker, isMainThread } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { VERSION } from '../../src/net/protocol.js';
const url = 'ws://127.0.0.1:8821/race';
if (!isMainThread) {
  let cut = 0;
  for (let i = 0; i < 20; i++) { const ws = new WebSocket(url); ws.on('error', () => {}); ws.on('close', () => { cut++; console.log('  cut off', cut); });
    ws.on('open', () => { ws.send(JSON.stringify({ type: 'hello', v: VERSION })); setInterval(() => { for (let k = 0; k < 150; k++) ws.send(k % 100 ? 'x' : Buffer.alloc(1)); }, 10); }); }
} else {
  const ws = new WebSocket(url); let trips = [];
  await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ type: 'hello', v: VERSION }));
  ws.on('message', (d) => { const m = JSON.parse(d); if (m.type === 'pong') trips.push(performance.now() - m.t); });
  setInterval(() => ws.send(JSON.stringify({ type: 'ping', t: performance.now() })), 100);
  const report = (what) => { trips.sort((a, b) => a - b); console.log(what, `${trips.length} answers in 6 s, median ${trips[trips.length >> 1]?.toFixed(1)} ms, worst ${trips.at(-1)?.toFixed(0)} ms`); trips = []; };
  await new Promise((r) => setTimeout(r, 6000)); report('quiet:');
  const w = new Worker(fileURLToPath(import.meta.url));
  await new Promise((r) => setTimeout(r, 6000)); report('flood:');
  await new Promise((r) => setTimeout(r, 6000)); report('flood:');
  await w.terminate(); process.exit(0);
}
