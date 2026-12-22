// Fills a race server with people who fly, and reports what it costs.
// node tools/load.mjs [--rooms 6] [--people 4] [--seconds 60] [--bots mixed] [--port 8791] [--pace 48]
// Starts its own server the way `npm run race` does. CPU and memory are the server's alone, read once a second while every room is racing.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { MOTION, PATH, TICK_HZ, VERSION, packMotion } from '../src/net/protocol.js';
import { RACE_LIST } from '../src/world/courses.js';
import { Track } from '../src/world/track.js';

const opt = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : fallback; };
const [rooms, people, seconds, port, pace] = [['rooms', 6], ['people', 4], ['seconds', 60], ['port', 8791], ['pace', 48]].map(([k, v]) => Number(opt(k, v)));
const maps = RACE_LIST.map((c) => ({ id: c.id, course: c, track: new Track(c.path) })).filter((m) => m.track.length > 1500);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const probe = `import { monitorEventLoopDelay } from 'node:perf_hooks'; const d = monitorEventLoopDelay({ resolution: 5 }); d.enable();
setInterval(() => { process.send({ cpu: process.cpuUsage(), rss: process.memoryUsage.rss(), heap: process.memoryUsage().heapUsed, stall: d.max / 1e6 }); d.reset(); }, 1000).unref();`;
const root = fileURLToPath(new URL('..', import.meta.url)), run = JSON.parse(readFileSync(`${root}/package.json`, 'utf8')).scripts.race.split(' ').slice(1);
const server = spawn(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(probe)}`, ...run], { cwd: root, env: { ...process.env, PORT: port }, stdio: ['ignore', 'pipe', 'inherit', 'ipc'] });
const said = [];
const built = new Promise((done) => server.stdout.on('data', (d) => { said.push(String(d).trim()); if (/maps built/.test(d)) done(); }));

const count = { packets: 0, bytes: 0, sent: 0, finishes: 0, strikes: 0, errors: 0, closed: 0 };
const gaps = [];

class Flyer {
  constructor(room, seat) {
    this.pace = pace * (0.94 + 0.04 * seat);
    this.map = maps[room % maps.length];
    this.ws = new WebSocket(`ws://127.0.0.1:${port}${PATH}`, { headers: { 'x-forwarded-for': `10.0.${room}.1` } });
    this.ws.on('open', () => this.say('hello', { v: VERSION, name: `Flyer ${seat}`, color: seat }));
    this.ws.on('close', () => { if (!over) count.closed++; });
    this.ws.on('error', () => count.errors++);
    this.seated = new Promise((done) => { this.sit = done; });
    this.ws.on('message', (data, binary) => {
      count.bytes += data.length;
      if (binary) {
        const now = performance.now();
        if (this.lastAt && now - this.lastAt < 1000) gaps.push(now - this.lastAt);
        this.lastAt = now;
        count.packets++;
        return;
      }
      const m = JSON.parse(data);
      if (m.type === 'welcome') { this.id = m.id; this.welcome?.(); }
      else if (m.type === 'pong') this.offset = m.now - performance.now();
      else if (m.type === 'room') this.follow(m);
      else if (m.type === 'item') this.item = { kind: m.kind, at: performance.now() + 1500 };
      else if (m.type === 'finish') count.finishes++;
      else if (m.type === 'strike') count.strikes++;
      else if (m.type === 'error') count.errors++;
    });
  }

  say(type, fields = {}) { this.ws.send(JSON.stringify({ type, ...fields })); }

  follow(room) {
    const phase = `${room.round} ${room.phase}`;
    this.room = room;
    this.sit();
    if (phase === this.phase) return;
    this.phase = phase;
    if (room.phase === 'lobby') { this.say('vote', { map: this.map.id }); this.say('ready', { on: true }); this.say('ping', { t: 0 }); }
    if (room.phase === 'load') this.say('loaded', { round: room.round });
    if (room.phase === 'grid') { this.flying = true; this.gate = 0; this.relic = 0; this.item = null; }
    if (room.phase === 'results') this.flying = false;
  }

  // Flies down the middle of the course at a steady speed and reports like the game does.
  fly() {
    if (!this.flying || this.ws.readyState !== 1) return;
    const map = maps.find((m) => m.id === this.room.map), { track, course } = map;
    const t = performance.now() + this.offset - this.room.startAt, s = Math.min(track.length, Math.max(0, t / 1000) * this.pace);
    const p = track.at(s), v = track.tangent(s).multiplyScalar(t > 0 ? this.pace : 0);
    this.ws.send(packMotion(MOTION.up, [{ id: this.id, t, flags: 0, position: p, velocity: v, yaw: 0, s, flow: 0.5, left: p, right: p }]));
    count.sent++;
    const gates = course.gates, at = (i) => (gates[i].s < 0 ? track.length + gates[i].s : gates[i].s);
    while (this.gate < gates.length && s >= at(this.gate)) {
      const time = at(this.gate) / this.pace;
      if (this.gate < gates.length - 1) this.say('gate', { index: this.gate, t: time });
      else { this.say('finish', { t: time }); this.flying = false; }
      this.gate++;
    }
    if (!this.item && s > 345 + this.relic * 430) this.say('grab', { index: this.relic++ * 3 + 1 });
    if (this.item && performance.now() > this.item.at) { this.say('use', { kind: this.item.kind }); this.item = null; }
  }
}

let over = false;
const samples = [];
try {
  await built;
  const all = [];
  for (let r = 0; r < rooms; r++) {
    const crew = Array.from({ length: people }, (_, i) => new Flyer(r, i));
    await Promise.all(crew.map((f) => new Promise((done) => { f.welcome = done; })));
    crew[0].say('create');
    await crew[0].seated;
    if (opt('bots')) crew[0].say('option', { bots: opt('bots') });
    for (const f of crew.slice(1)) f.say('join', { code: crew[0].room.code });
    all.push(...crew);
  }
  const lead = all.filter((_, i) => i % people === 0);
  let last = null;
  server.on('message', (m) => {
    const now = performance.now(), racing = lead.filter((f) => ['grid', 'race'].includes(f.room?.phase)).length;
    if (last) samples.push({ racing, cpu: ((m.cpu.user + m.cpu.system - last.m.cpu.user - last.m.cpu.system) / 1000 / (now - last.now)) * 100, rss: m.rss / 1048576, heap: m.heap / 1048576, stall: m.stall });
    last = { m, now };
  });
  const end = performance.now() + seconds * 1000;
  let due = performance.now();
  while (performance.now() < end) {
    due += 1000 / TICK_HZ;
    for (const f of all) f.fly();
    await sleep(Math.max(0, due - performance.now()));
  }
  over = true;
  const full = samples.filter((s) => s.racing === rooms), mean = (list, f) => list.reduce((a, b) => a + f(b), 0) / list.length, sorted = gaps.sort((a, b) => a - b);
  const racers = lead.map((f) => f.room.players.length);
  console.log(said.join('\n'));
  console.log(`${rooms} rooms of ${people} people, ${racers.reduce((a, b) => a + b, 0)} racers with bots, on ${new Set(lead.map((f) => f.room.map)).size} maps. ${full.length} of ${samples.length} s with every room racing`);
  console.log(`cpu    ${mean(full, (s) => s.cpu).toFixed(1)}% of one core on average, ${Math.max(...full.map((s) => s.cpu)).toFixed(1)}% in the worst second`);
  console.log(`memory ${Math.max(...samples.map((s) => s.rss)).toFixed(0)} MB resident at most, ${samples.at(-1).rss.toFixed(0)} at the end, heap ${samples.at(-1).heap.toFixed(0)}`);
  console.log(`motion gap ${sorted[Math.floor(sorted.length / 2)].toFixed(0)} ms median, ${sorted[Math.floor(sorted.length * 0.99)].toFixed(0)} ms p99. Longest event loop stall ${Math.max(...full.map((s) => s.stall)).toFixed(0)} ms`);
  console.log(`${count.packets} packets out, ${count.sent} in, ${(count.bytes / 1024 / seconds).toFixed(0)} KB/s out, ${count.finishes / people} finishes, ${count.strikes / people} strikes, ${count.errors} errors, ${count.closed} dropped`);
  if (!full.length || count.errors || count.closed) process.exitCode = 1;
  for (const f of all) f.ws.terminate();
} finally {
  server.kill();
}
setTimeout(() => process.exit(), 300);
