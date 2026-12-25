import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import WebSocket from 'ws';
import { FLIGHT } from '../src/core/constants.js';
import { MOTION, PATH, VERSION, packMotion, unpackMotion } from '../src/net/protocol.js';
import { attachRace } from '../server/attach.js';
import { Bot } from '../server/bots.js';
import { level, levels } from './server-kit.mjs';

const SPEED = 5; // the room's clock runs this much faster than the wall
const now = () => 1e9 + performance.now() * SPEED;
const listening = async (server) => { await new Promise((done) => server.listen(0, '127.0.0.1', done)); return server.address().port; };

// A scripted game: it votes, loads, flies a real Racer and reports what happened, all over the wire.
class Player {
  constructor(url, name, effort) {
    Object.assign(this, { name, effort, got: [], room: null, seen: new Set(), flyer: null });
    this.ws = new WebSocket(url);
    this.ws.binaryType = 'arraybuffer';
    this.ready = new Promise((resolve, reject) => {
      this.ws.on('open', () => this.say('hello', { v: VERSION, name, color: 1 }));
      this.ws.on('error', reject);
      this.ws.on('message', (data, binary) => {
        if (binary) { for (const s of unpackMotion(data, MOTION.down)) this.seen.add(s.id); return; }
        const m = JSON.parse(data);
        this.got.push(m);
        if (m.type === 'welcome') { this.id = m.id; resolve(); }
        if (m.type === 'room') this.follow(m);
        if (m.type === 'item') this.flyer?.racer.give(m.kind);
        if (m.type === 'strike' && m.to === this.id) this.flyer?.racer.strike(m.kind, m.from);
      });
    });
  }

  say(type, fields = {}) { this.ws.send(JSON.stringify({ type, ...fields })); }

  follow(room) {
    const before = this.room?.phase;
    this.room = room;
    if (room.phase === before) return;
    if (room.phase === 'load') this.say('loaded', { round: room.round });
    if (room.phase === 'grid') {
      const character = { rank: 0, effort: this.effort, top: 1, hands: 0.8, reflex: 0.2, spot: 0, mercy: 0, clumsy: false };
      this.flyer = new Bot({ level, slot: room.grid.indexOf(this.id), rivals: [], character, random: Math.random });
      this.step = 0;
      this.timer = setInterval(() => this.fly(), 25);
    }
    if (room.phase === 'results') clearInterval(this.timer);
  }

  fly() {
    const { racer } = this.flyer, goal = Math.floor((now() - this.room.startAt) / 1000 / FLIGHT.STEP);
    if (goal > 0) racer.begin();
    for (; this.step < goal; this.step++) {
      this.flyer.step(FLIGHT.STEP);
      for (const e of racer.drain()) {
        if (e.type === 'gate') this.say('gate', { index: e.index, t: racer.time });
        if (e.type === 'finish') this.say('finish', { t: racer.time });
        if (e.type === 'relic') this.say('grab', { index: e.index });
        if (e.type === 'use') this.say('use', { kind: e.kind });
      }
    }
    this.ws.send(packMotion(MOTION.up, [this.flyer.snapshot(0, now() - this.room.startAt)]));
  }

  async until(check, ms = 15000) {
    const end = performance.now() + ms;
    while (!check()) {
      if (performance.now() > end) throw new Error(`${this.name} is stuck in ${this.room?.phase}`);
      await new Promise((r) => setTimeout(r, 10));
    }
  }
}

test('two people and bots fly a whole race over real sockets', async () => {
  const log = [], server = createServer(), race = attachRace(server, { levels, now, log: (line) => log.push(line) });
  const url = `ws://127.0.0.1:${await listening(server)}${PATH}`;
  const a = new Player(url, 'Ann', 1), b = new Player(url, 'Ben', 0.3);
  try {
    await Promise.all([a.ready, b.ready]);
    a.say('create');
    await a.until(() => a.room);
    b.say('join', { code: a.room.code });
    await b.until(() => b.room);
    a.say('ping', { t: 5 });
    a.say('vote', { map: 7 });
    b.say('vote', { map: 7 });
    for (const p of [a, b]) p.say('ready', { on: true });
    await a.until(() => a.room.phase === 'results');
    await b.until(() => b.room.phase === 'results');

    assert.deepEqual(a.room, b.room, 'both see the same room');
    assert.equal(a.room.map, 7);
    const { results } = a.room, bots = a.room.players.filter((p) => p.bot).map((p) => p.id);
    assert.equal(results.length, 6);
    assert.equal(bots.length, 4);
    for (const { id, time } of results) assert.ok(time > 5 && time < 40, `${id} took ${time}`);
    assert.deepEqual(results.map((r) => r.time), results.map((r) => r.time).sort((x, y) => x - y));
    for (const p of [a, b]) {
      assert.equal(results.find((r) => r.id === p.id).time, Math.round(p.flyer.racer.time * 1000) / 1000, 'their own time stands');
      assert.deepEqual([...p.seen].sort(), results.map((r) => r.id).sort(), 'everyone was seen flying');
    }
    assert.ok(Math.abs(a.got.find((m) => m.type === 'pong').now - now()) < 60000);
    a.ws.terminate();
    await b.until(() => b.room.players.some((p) => p.id === a.id && !p.online));
    assert.deepEqual(log, []);
  } finally {
    clearInterval(a.timer);
    clearInterval(b.timer);
    race.close();
    a.ws.terminate();
    b.ws.terminate();
    await new Promise((done) => server.close(done));
  }
});

test('sockets meant for someone else are left alone, and oversized messages end the call', async () => {
  const server = createServer(), race = attachRace(server, { levels, log: () => {} }), port = await listening(server);
  const outcome = (ws) => new Promise((done) => { ws.on('close', (code) => done(code)); ws.on('error', () => done('refused')); });
  try {
    assert.equal(await outcome(new WebSocket(`ws://127.0.0.1:${port}/elsewhere`)), 'refused');
    assert.equal(await outcome(new WebSocket(`ws://127.0.0.1:${port}${PATH}`, { origin: 'https://evil.example' })), 'refused');
    const big = new WebSocket(`ws://127.0.0.1:${port}${PATH}`);
    big.on('open', () => big.send('x'.repeat(5000)));
    assert.equal(await outcome(big), 1009);

    let asked = null;
    server.on('upgrade', (req, socket) => { if (!req.url.startsWith(PATH)) { asked = req.url; socket.end('HTTP/1.1 418 Teapot\r\n\r\n'); } });
    await outcome(new WebSocket(`ws://127.0.0.1:${port}/hmr`));
    assert.equal(asked, '/hmr', 'another listener still gets its own sockets');
  } finally {
    race.close();
    await new Promise((done) => server.close(done));
  }
});

test('the dev server carries races and its own live reload on one port', async () => {
  const { createServer: createVite } = await import('vite');
  // The accounts of whoever plays on this computer are none of a test's business.
  const state = process.env.STATE_DIRECTORY = await mkdtemp(join(tmpdir(), 'soar-dev-'));
  const vite = await createVite({ configFile: new URL('../vite.config.js', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'), logLevel: 'silent', server: { port: 0, host: '127.0.0.1', hmr: true }, optimizeDeps: { noDiscovery: true, include: [] } });
  const first = (ws) => new Promise((done, fail) => { ws.on('message', (data) => done(JSON.parse(data).type)); ws.on('error', fail); ws.on('open', () => ws.protocol || ws.send(JSON.stringify({ type: 'hello', v: VERSION, name: 'Ann', color: 0 }))); });
  const sockets = [];
  try {
    await vite.listen();
    const { port } = vite.httpServer.address(), dial = (path, protocol) => { const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`, protocol); sockets.push(ws); return ws; };
    assert.equal(await first(dial('/', 'vite-hmr')), 'connected');
    let answer = null;
    for (let i = 0; i < 20 && !answer; i++) answer = await Promise.race([first(dial(PATH)), new Promise((r) => setTimeout(r, 250, null))]);
    assert.equal(answer, 'welcome');
    assert.ok(existsSync(join(state, 'soar.db')));
  } finally {
    for (const ws of sockets) ws.terminate();
    await vite.close();
    delete process.env.STATE_DIRECTORY;
    await rm(state, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  }
});
