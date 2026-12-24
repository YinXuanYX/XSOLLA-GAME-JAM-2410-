// node tests/break/browser.mjs go|crash|pause|watch|leave|reload|deaf|link|leak
import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';
import { VERSION } from '../../src/net/protocol.js';
import { PORT, rig, sleep } from './rig.mjs';

const name = process.argv[2], say = (...a) => console.log(name + ':', ...a);
const screen = () => document.querySelector('.soar-ui').dataset.screen;
const home = () => game.race.finished;   // the local racer crossed the line

const RUN = {
  // One GO for each start, on a line with 200 ms delay.
  async go() {
    const r = await rig({ delay: 100, jitter: 40 }), page = await r.open();
    await page.evaluate(() => { window.counts = []; const was = game.audio.count.bind(game.audio); game.audio.count = (n) => { counts.push([n, Math.round(game.race.link.now() - game.race.room.startAt)]); was(n); }; });
    await r.start(page);
    await r.until(page, () => game.race.stage === 'race'); await sleep(1500);
    say('count calls [n, ms after the signal]', JSON.stringify(await page.evaluate(() => counts)));
    return r;
  },
  // The server process dies and comes back, or the seat ran out while a phone slept.
  async crash() {
    const r = await rig(), page = await r.open();
    await page.evaluate(() => { game.race.enter(); game.race.act('create'); });
    await r.until(page, () => game.race.room?.phase === 'lobby');
    r.hub.rooms.clear(); r.hub.people.clear(); r.hub.byId.clear(); r.hub.clients.clear();
    for (const s of r.line.sockets) s.destroy();
    await sleep(4000);
    await page.keyboard.press('KeyR'); await sleep(1500);
    say(JSON.stringify(await page.evaluate(() => ({ link: game.race.link.state, stillInRoom: game.race.room?.code, screen: document.querySelector('.soar-ui').dataset.screen, ready: game.race.me?.ready, phase: game.race.room?.phase, me: game.race.id, notice: document.querySelector('.race-lost').classList.contains('on') }))), 'server rooms', r.hub.rooms.size);
    return r;
  },
  // Esc just after the line, then Resume.
  async pause() {
    const r = await rig(), page = await r.open({ auto: '1' });
    await r.start(page);
    await r.until(page, home, 100000);
    say('hud time at the line', await page.evaluate(() => game.race.time.toFixed(2)));
    await sleep(500); await page.keyboard.press('Escape'); await sleep(300);
    say('hud time 0.8 s later', await page.evaluate(() => game.state.run.time.toFixed(2)), 'screen', await page.evaluate(screen));
    await r.until(page, () => game.race.stage === 'watch', 5000);
    for (let i = 0; i < 3; i++) { await page.evaluate(() => document.querySelector('[data-act="resume"]').click()); await sleep(200); }
    say('screen after three presses of Resume', await page.evaluate(screen), 'overlay', await page.evaluate(() => game.state.overlay));
    return r;
  },
  // R while watching.
  async watch() {
    const r = await rig(), page = await r.open({ auto: '1' });
    await r.start(page);
    await r.until(page, () => game.race.stage === 'watch', 100000);
    const look = () => page.evaluate(() => ({ ghost: game.race.ghost.state, camera: game.camera.position.toArray().map(Math.round), watched: game.race.rivals.byId.get(game.race.live.watching)?.position.toArray().map(Math.round) }));
    await sleep(700); say('before R', JSON.stringify(await look())); await page.keyboard.press('KeyR');
    await sleep(300); say('0.3 s after', JSON.stringify(await look())); await sleep(2500); say('2.8 s after', JSON.stringify(await look()));
    return r;
  },
  // Leave during the slow motion of the finish.
  async leave() {
    const r = await rig(), page = await r.open({ auto: '1' });
    await page.evaluate(() => { window.moods = []; const was = game.audio.setMood.bind(game.audio); game.audio.setMood = (m) => { moods.push(m); was(m); }; });
    await r.start(page);
    await r.until(page, home, 100000);
    await sleep(300); await page.evaluate(() => game.race.act('leave')); await sleep(2500);
    say('menu speed', await page.evaluate(() => game.state.slow), 'music', await page.evaluate(() => moods.join(' > ')), 'mode', await page.evaluate(() => game.state.mode));
    // Back, then Start at once: the title is there while the wipe still runs.
    await page.evaluate(() => { document.querySelector('[data-act="race-close"]').click(); game.play(1); });
    await sleep(2500);
    say('after Back and an instant solo start: mode', await page.evaluate(() => game.state.mode), 'screen', await page.evaluate(screen));
    return r;
  },
  // Reload in a race while the server holds an item for you.
  async reload() {
    const r = await rig(), page = await r.open();
    await r.start(page, 1);
    await r.until(page, () => game.race.stage === 'race');
    const { code, id } = await page.evaluate(() => ({ code: game.race.room.code, id: game.race.id }));
    const race = r.hub.rooms.get(code).race;
    await r.until(page, () => game.race.racer.relics[0] || game.race.racer.item, 30000).catch(() => {});
    race.entries.get(id).item = 'bolt'; race.entries.get(id).taken.add(0).add(1).add(2);
    await page.reload(); await r.until(page, () => game.race?.stage === 'race', 40000);
    say('same seat', await page.evaluate((was) => game.race.id === was, id), 'server item', race.entries.get(id).item, 'client item', await page.evaluate(() => game.race.racer.item));
    await r.until(page, () => game.race.racer.item, 25000).catch(() => {});
    await sleep(6000);
    say('6 s after the next pickup the slot is', await page.evaluate(() => game.race.racer.item));
    return r;
  },
  // The line goes silent without closing, as when a phone leaves the wifi.
  async deaf() {
    const r = await rig(), page = await r.open({ auto: '0.5' });
    await r.start(page, 3, 'hard');
    await r.until(page, () => game.race.stage === 'race'); await sleep(3000);
    r.line.dead = true;
    for (const t of [5, 10, 15, 25, 38]) { await sleep(t === 5 ? 5000 : t === 10 ? 5000 : t === 15 ? 5000 : t === 25 ? 10000 : 13000);
      say(`${t} s of silence:`, JSON.stringify(await page.evaluate(() => ({ link: game.race.link.state, stage: game.race.stage, place: game.race.live.place, rivalsShown: game.race.rivals.list.filter((x) => x.shown).length, notice: document.querySelector('.race-lost').classList.contains('on') }))), 'server rooms', r.hub.rooms.size); }
    return r;
  },
  // An invite link with somebody else's server in it.
  async link() {
    const http = createServer(), evil = new WebSocketServer({ server: http });
    evil.on('connection', (ws, req) => { say('the stranger got a caller from', req.headers.origin); ws.on('message', (d) => { const m = JSON.parse(d); if (m.type !== 'hello') return; say('and their token field', typeof m.token);
      ws.send(JSON.stringify({ type: 'welcome', id: 1, token: 'x', v: VERSION }));
      ws.send(JSON.stringify({ type: 'room', code: 'KITE', open: false, host: 1, phase: 'lobby', round: 0, endsAt: null, cup: { race: 1, of: 4, over: false }, bots: 'off', allows: { items: true, assist: true }, maps: [5], map: null, tied: null, startAt: null, grid: [], results: [], players: [{ id: '"><img src=x onerror="window.pwned=document.domain">', name: 'a', color: 1, bot: false, ready: false, vote: null, points: 0, wins: 0, online: true, racing: false }] }));
      ws.send(JSON.stringify({ type: 'chat', lines: [{ n: 1, id: '"><img src=x onerror="window.pwned=2">', name: '<img src=x onerror="window.pwned=3">', color: '"><img src=x onerror="window.pwned=4">', text: '<img src=x onerror="window.pwned=5">' }] })); }); });
    await new Promise((d) => http.listen(8823, d));
    const r = await rig(), page = await r.open({ auto: '', query: '&room=KITE', url: 'ws://127.0.0.1:8823/' });
    await sleep(2500);
    say('code from the stranger ran in the page:', await page.evaluate(() => window.pwned ?? false), 'their chat line reads', await page.evaluate(() => document.querySelector('.chat-log li')?.textContent));
    return r;
  },
  // The line is cut in every phase of two races in a row, on 200 ms with jitter and stalls for lost packets.
  async cuts() {
    const r = await rig({ delay: 100, jitter: 30, phases: { results: { ms: 5000 }, lobby: { ms: 6000 } } }), page = await r.open({ auto: '1' });
    await page.evaluate(() => { window.seen = []; setInterval(() => { const x = `${game.race.room?.phase}/${game.race.stage}/${document.querySelector('.soar-ui').dataset.screen}`; if (seen.at(-1) !== x) seen.push(x); }, 60); });
    const loss = setInterval(() => { r.line.delay = Math.random() < 0.05 ? 400 : 100; }, 50);
    await r.start(page);
    for (let round = 1; round <= 2; round++) {
      for (const phase of ['draw', 'load', 'grid', 'race', 'results', 'lobby']) {
        await r.until(page, (p, k) => game.race.room?.phase === p && (p === 'lobby' || game.race.room.round === k), 60000, phase, round);
        await sleep(phase === 'race' ? 3000 : 400); for (const s of r.line.sockets) s.destroy(); r.line.sockets.clear();
        if (phase === 'results') say('race', round, JSON.stringify(await page.evaluate(() => ({ time: game.race.time, mine: game.race.room.results.find((x) => x.id === game.race.id), relics: game.race.racer.relics.length, slow: game.state.slow }))));
      }
    }
    clearInterval(loss);
    say((await page.evaluate(() => seen)).join(' > '));
    return r;
  },
  // Leave a busy lobby on a 300 ms line, then on a fast one.
  async leaving() {
    const r = await rig({ delay: 150 }), page = await r.open();
    await page.evaluate(() => { game.race.enter(); game.race.act('create'); });
    await r.until(page, () => game.race.room?.phase === 'lobby');
    const code = await page.evaluate(() => game.race.room.code), { default: WebSocket } = await import('ws'), friend = new WebSocket(`ws://127.0.0.1:${PORT}/race`);
    await new Promise((d) => friend.on('open', d));
    friend.send(JSON.stringify({ type: 'hello', v: VERSION, name: 'F', color: 3 })); friend.send(JSON.stringify({ type: 'join', code }));
    let on = 0; const busy = setInterval(() => friend.send(JSON.stringify({ type: 'vote', map: 5 + (on++ % 3) })), 120);
    await sleep(1000);
    say(await page.evaluate(async () => { const seen = [], t = performance.now(), id = setInterval(() => { const x = document.querySelector('.soar-ui').dataset.screen; if (seen.at(-1)?.[0] !== x) seen.push([x, Math.round(performance.now() - t)]); }, 5); game.race.act('leave'); await new Promise((d) => setTimeout(d, 900)); clearInterval(id); return JSON.stringify(seen); }));
    clearInterval(busy); friend.close();
    return r;
  },
  // Ten races, then home. Counts what is left behind.
  async leak() {
    const r = await rig({ phases: { draw: { ms: 200 }, load: { ms: 8000 }, grid: { ms: 700 }, race: { ms: 2500 }, results: { ms: 900 }, lobby: { ms: 300 } } });
    const count = () => { const wrap = (o, k, f) => { const was = o[k]; o[k] = function (...a) { f(this, ...a); return was.apply(this, a); }; };
      window.tally = { listen: 0, audio: 0 };
      wrap(EventTarget.prototype, 'addEventListener', (t) => { if (t === window || t === document) tally.listen++; }); wrap(EventTarget.prototype, 'removeEventListener', (t) => { if (t === window || t === document) tally.listen--; });
      wrap(AudioNode.prototype, 'connect', () => { tally.audio++; }); };
    const page = await r.open(); await page.evaluate(count);
    const cdp = await page.createCDPSession();
    const look = async () => { await cdp.send('HeapProfiler.collectGarbage'); const { metrics } = await cdp.send('Performance.getMetrics'); const m = Object.fromEntries(metrics.map((x) => [x.name, x.value]));
      return { ...(await page.evaluate(() => ({ round: game.race.room?.round, map: game.state.level.course.id, geo: game.renderer.info.memory.geometries, tex: game.renderer.info.memory.textures, prog: game.renderer.info.programs.length, scene: game.scene.children.length, fx: game.pipeline.fx.children.length, listen: tally.listen }))), nodes: m.Nodes, listeners: m.JSEventListeners, audio: m.AudioHandlers, heapMB: Math.round(m.JSHeapUsedSize / 1e6) }; };
    await cdp.send('Performance.enable');
    await r.start(page);
    for (let n = 1; n <= 10; n++) {
      await r.until(page, (k) => game.race.room?.round === k && game.race.stage === 'podium', 40000, n);
      if ([1, 2, 5, 8, 10].includes(n)) say(JSON.stringify(await look()));
      await r.until(page, () => game.race.room?.phase === 'lobby');
      await page.evaluate((m) => { game.race.act('vote', { map: m }); game.race.act('start'); }, 5 + (n % 3));
    }
    return r;
  },
};
let r; try { r = await RUN[name](); } catch (e) { console.log(e); process.exitCode = 1; } finally { r ? await r.close() : process.exit(1); }
