import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Account } from '../src/game/account.js';
import { Profile } from '../src/game/profile.js';
import { Save, cleanSettings, slotOf, unpacked } from '../src/game/save.js';

// ---- a small world: one server as docs/ACCOUNTS.md has it, browsers with tabs, and a clock that only moves when told ----

const medals = { author: 30, gold: 36, silver: 46, bronze: 70 };
const LAP = { id: 1, medals }, TOWER = { id: 2, slot: '2b', medals };
const STORM = { id: 4, endless: true, medals: { author: 9000, gold: 6000, silver: 3500, bronze: 1500 } };
const COURSES = [LAP, TOWER, STORM];
const GHOST = [1, 2, 3, 4, 5, 6], WEEK = 7 * 86400e3;
const copy = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const rest = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };

function makeClock() {
  let now = 1.8e12, timers = [];
  return {
    now: () => now,
    set(run, ms) { const timer = { run, at: now + ms }; timers.push(timer); return timer; },
    clear(timer) { timers = timers.filter((t) => t !== timer); },
    async pass(ms) {
      const until = now + ms;
      for (;;) {
        await rest();
        const next = timers.filter((t) => t.at <= until).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        now = next.at;
        this.clear(next);
        next.run();
      }
      now = until;
      await rest();
    },
  };
}

function makeServer() {
  const people = new Map(), sessions = new Map();
  let ids = 0;
  const server = {
    people, log: [], down: false, hold: null, cut: null, believes: () => true, signIn: true,
    of: (who) => people.get(who),
    runs: (who) => Object.fromEntries(Object.entries(people.get(who).runs).map(([slot, { best }]) => [slot, best])),
    count: (line) => server.log.filter((l) => l === line).length,
    google(jar, who) {
      if (!people.has(who)) people.set(who, { id: `p${++ids}`, name: null, color: null, look: null, settings: null, runs: {} });
      sessions.set(jar.cookie = `s${sessions.size + 1}`, who);
    },
    end(jar) { sessions.delete(jar.cookie); },
    alive: (jar) => sessions.has(jar.cookie),
    // `cut`: { at, after } kills the line around one request, before or after the server has done it.
    fetchFor: (jar) => async (url, { method, headers, body, signal }) => {
      const line = `${method} ${url}`, n = server.log.push(line), { cookie } = jar;
      const lost = () => new TypeError('Failed to fetch');
      if (server.down || (server.cut?.at === n && !server.cut.after)) throw lost();
      const answer = handle(line, cookie, headers, body && JSON.parse(body));
      if (server.hold) await Promise.race([server.hold, new Promise((_, no) => signal.addEventListener('abort', () => no(lost())))]);
      if (server.cut?.at === n) throw lost();
      return answer;
    },
  };
  const answer = (status, said, more = {}) => ({ status, headers: { get: (name) => more[name] ?? null }, json: async () => (typeof said === 'string' ? JSON.parse(said) : copy(said)) });
  const place = (course, who) => {
    const slot = slotOf(course), board = [...people].filter(([, p]) => p.runs[slot]).sort(([, a], [, b]) => (course.endless ? -1 : 1) * (a.runs[slot].best - b.runs[slot].best));
    return { place: board.findIndex(([name]) => name === who) + 1, of: board.length };
  };
  function handle(line, cookie, headers, body) {
    if (server.instead) return answer(...server.instead);
    const who = sessions.get(cookie), me = people.get(who), four = () => ({ name: me.name, color: me.color, look: me.look, settings: me.settings });
    if (line === 'GET /api/me') {
      if (!me) return answer(200, { signIn: server.signIn, player: null });
      const runs = Object.fromEntries(COURSES.filter((c) => me.runs[slotOf(c)]).map((c) => [slotOf(c), { ...me.runs[slotOf(c)], ...(c.endless && { ghost: null }), ...place(c, who) }]));
      return answer(200, { signIn: server.signIn, player: { id: me.id, ...four(), runs } });
    }
    if (!me || (headers['soar-player'] ?? me.id) !== me.id) return answer(401, { error: 'guest' });
    if (server.often) return answer(429, { error: 'often' }, { 'retry-after': '30' });
    if (line === 'POST /api/signout') { sessions.delete(cookie); return answer(204); }
    if (line === 'DELETE /api/me') { people.delete(who); sessions.delete(cookie); return answer(204); }
    if (line === 'PUT /api/me') {
      for (const key of ['name', 'color', 'look']) if (key in body) me[key] = body[key];
      if ('settings' in body) me.settings = cleanSettings(body.settings);
      server.put = body;
      return answer(200, four());
    }
    if (line === 'POST /api/runs') {
      const course = COURSES.find((c) => c.id === body.course), slot = course && slotOf(course), old = me.runs[slot];
      if (!course || !Number.isFinite(body.value) || !body.ghost?.length || !Array.isArray(body.splits)) return answer(400, { error: 'bad' });
      if (!server.believes(body)) return answer(422, { error: 'flight' });
      const better = !old || (course.endless ? body.value > old.best : body.value < old.best);
      if (better) me.runs[slot] = { best: body.value, splits: body.splits, ghost: body.ghost };
      return answer(200, { better, best: me.runs[slot].best, ...place(course, who) });
    }
    const course = COURSES.find((c) => line === `GET /api/board/${c.id}`);
    if (course) return answer(200, { rows: [...people.values()].filter((p) => p.runs[slotOf(course)]).map((p) => ({ id: p.id, name: p.name, value: p.runs[slotOf(course)].best })), me: null, of: 0 });
    return answer(404, { error: 'nothing' });
  }
  return server;
}

function makeBrowser(server, clock, { storage = makeStorage(), mouse = true, blocksWindows = false } = {}) {
  const jar = {}, tabs = new Set();
  const browser = {
    jar, storage,
    open(search = '') {
      const tab = { windows: [], went: null, ears: {}, channels: [] };
      tab.page = {
        location: { search, assign: (url) => { tab.went = url; } },
        open: (url) => { tab.windows.push(url); return blocksWindows ? null : {}; },
        addEventListener: (type, ear) => { tab.ears[type] = ear; },
        BroadcastChannel: class {
          constructor(name) { this.name = name; tab.channels.push(this); }
          postMessage(data) { for (const other of tabs) if (other !== tab) for (const c of other.channels) if (c.name === this.name) queueMicrotask(() => tabs.has(other) && c.onmessage?.({ data })); }
        },
      };
      // A closed tab hears nothing more and its requests die with it.
      const alive = (job) => (...args) => (tabs.has(tab) ? job(...args) : new Promise(() => {}));
      tab.save = new Save(storage);
      tab.profile = new Profile(storage);
      tab.account = new Account({ save: tab.save, profile: tab.profile, courses: COURSES, mouse: () => mouse, page: tab.page, storage, clock, fetch: alive(server.fetchFor(jar)) });
      tab.fly = (course, value, { auto } = {}) => {
        const done = tab.save.submit(course, value, [value / 2], GHOST, auto);
        return tab.account.finish(course, done.run);
      };
      tab.best = () => Object.fromEntries(Object.entries(tab.save.records).map(([slot, { best }]) => [slot, best]));
      tab.close = () => tabs.delete(tab);
      tabs.add(tab);
      tab.account.start();
      return tab;
    },
    say(data) { for (const tab of tabs) for (const c of tab.channels) c.onmessage?.({ data }); },
    // What the small window does: the server sets a new cookie and the last page of it tells everyone.
    async google(who) {
      server.google(jar, who);
      browser.say('signed-in');
      await rest();
    },
  };
  return browser;
}

function makeStorage({ full = false, blocked = false } = {}) {
  const kept = new Map(), storage = {
    kept, full, blocked,
    getItem(key) { if (storage.blocked) throw new Error('SecurityError'); return kept.get(key) ?? null; },
    setItem(key, value) { if (storage.full || storage.blocked) throw new Error('QuotaExceededError'); kept.set(key, value); },
  };
  return storage;
}

function world() {
  const clock = makeClock(), server = makeServer();
  return { clock, server, browser: (options) => makeBrowser(server, clock, options) };
}

const says = (tab) => ({ state: tab.account.state, why: tab.account.why, id: tab.account.id });

// ---- what a player notices ----

test('a guest with times, a name and settings keeps them all on signing in for the first time', async () => {
  const { server, browser, clock } = world(), tab = browser().open();
  await rest();
  assert.deepEqual(says(tab), { state: 'out', why: null, id: null });
  tab.profile.change({ name: 'Mango Kite', color: 5, look: { skin: 'frost' } });
  tab.save.change({ sensitivity: 1.7, invertY: true });
  assert.equal(await tab.fly(LAP, 41), null, 'a guest has no place on a board');
  tab.fly(STORM, 5200);
  await clock.pass(60000);
  assert.deepEqual([...new Set(server.log)], ['GET /api/me'], 'a guest sends nothing');

  const here = browser();
  here.storage.kept.set('soar.v5', JSON.stringify({ settings: { ...tab.save.settings }, records: tab.save.records }));
  here.storage.kept.set('soar.racer', JSON.stringify({ hooked: 3, name: 'Mango Kite', color: 5, look: { skin: 'frost' } }));
  const page = here.open();
  await rest();
  await here.google('ana');
  assert.deepEqual(says(page), { state: 'in', why: null, id: 'p1' });
  const ana = server.of('ana');
  assert.deepEqual([ana.name, ana.color, ana.look.skin], ['Mango Kite', 5, 'frost']);
  assert.deepEqual([ana.settings.sensitivity, ana.settings.invertY], [1.7, true]);
  assert.deepEqual(server.runs('ana'), { 1: 41, 4: 5200 });
  assert.deepEqual(unpacked(ana.runs[4].ghost), GHOST, 'the referee needs the ghost of an Endless run');
  assert.deepEqual([page.best(), page.profile.name, page.profile.hooked, page.save.settings.sensitivity], [{ 1: 41, 4: 5200 }, 'Mango Kite', 3, 1.7]);
  assert.deepEqual(page.account.placeOf(LAP), { place: 1, of: 1 });
});

test('two devices end up with the better run of each course', async () => {
  const { server, browser } = world(), pc = browser(), phone = browser({ mouse: false }), a = pc.open(), b = phone.open();
  a.fly(LAP, 40); a.fly(STORM, 3000);
  b.fly(LAP, 38); b.fly(TOWER, 55); b.fly(STORM, 7000);
  await rest();
  await pc.google('ana');
  await phone.google('ana');
  await a.account.sync();
  const all = { 1: 38, '2b': 55, 4: 7000 };
  assert.deepEqual([server.runs('ana'), a.best(), b.best()], [all, all, all]);
  assert.deepEqual(a.save.records['2b'].ghost, GHOST, 'the ghost comes along to fly against');
  assert.equal(a.save.records[1].medal, 'silver');
  const sent = server.log.length;
  await a.account.sync(); await b.account.sync();
  assert.deepEqual(server.log.slice(sent), ['GET /api/me', 'GET /api/me'], 'once both agree nothing more is sent');
});

test('signing in to an account that is set up brings its name and settings, and keeps what it never had', async () => {
  const { server, browser } = world(), pc = browser(), phone = browser({ mouse: false }), a = pc.open();
  a.profile.change({ name: 'Ana', color: 2 });
  a.save.change({ fov: 90, music: 0.1 });
  await pc.google('ana');
  const b = phone.open(), corner = { landscape: { left: { x: 90, y: -90, size: 1.4 } } };
  b.save.change({ touchLayout: corner, fov: 75 });
  b.profile.change({ name: 'Somebody', look: { crest: 'horns' } });
  b.fly(TOWER, 61);
  await phone.google('ana');
  assert.deepEqual([b.profile.name, b.profile.color, b.save.settings.fov, b.save.settings.music], ['Ana', 2, 90, 0.1]);
  assert.equal(b.save.settings.touchLayout.landscape.left.size, 1.4, 'a layout made on the phone survives');
  assert.equal(b.profile.look.crest, 'horns', 'so does the first look anyone picked');
  await a.account.sync();
  assert.deepEqual([a.save.settings.touchLayout.landscape.left.size, a.profile.look.crest, a.best()], [1.4, 'horns', { '2b': 61 }]);
  assert.equal(server.of('ana').settings.fov, 90);
});

test('what an update adds to the look is nobody’s choice yet', async () => {
  const { server, browser } = world(), pc = browser(), phone = browser({ mouse: false }), a = pc.open();
  a.profile.change({ look: { skin: 'frost' } });
  await pc.google('ana');
  a.close();
  const b = phone.open();
  await phone.google('ana');
  b.close();
  // Both browsers were last here before trails came, and so was the server.
  const old = ({ trail, tint, reach, ...look }) => look;
  for (const { storage: { kept } } of [pc, phone]) {
    const racer = JSON.parse(kept.get('soar.racer'));
    racer.look = old(racer.look);
    racer.heard.look = old(racer.heard.look);
    kept.set('soar.racer', JSON.stringify(racer));
  }
  server.of('ana').look = old(server.of('ana').look);
  const first = pc.open(), sent = server.log.length;
  await rest();
  assert.deepEqual(server.log.slice(sent), ['GET /api/me'], 'opening the page is no news');
  first.profile.change({ look: { ...first.profile.look, trail: 'comet' } });
  await first.account.sync();
  assert.equal(server.of('ana').look.trail, 'comet');
  const second = phone.open();
  await rest();
  assert.deepEqual([second.profile.look.trail, second.profile.look.skin], ['comet', 'frost'], 'the trail picked on the other device comes over');
  assert.equal(server.of('ana').look.trail, 'comet', 'and is not overruled');
});

test('two people on one computer never see each other’s times or names', async () => {
  const { server, browser, clock } = world(), shared = browser(), tab = shared.open();
  await rest();
  tab.profile.change({ name: 'Ana' });
  tab.fly(LAP, 33);
  await shared.google('ana');
  await tab.account.signOut();
  assert.deepEqual(says(tab), { state: 'out', why: null, id: null });
  assert.notEqual(tab.profile.name, 'Ana');
  assert.deepEqual(tab.best(), {});
  assert.ok(![...shared.storage.kept.values()].join().includes('Ana'), 'nothing of Ana stays once the server has it');

  tab.fly(TOWER, 50);
  await shared.google('ben');
  assert.deepEqual([tab.best(), server.runs('ben'), server.runs('ana')], [{ '2b': 50 }, { '2b': 50 }, { 1: 33 }]);
  assert.notEqual(server.of('ben').name, 'Ana');
  tab.profile.change({ name: 'Ben' });
  await clock.pass(5000);
  await tab.account.signOut();
  await shared.google('ana');
  assert.deepEqual([tab.profile.name, tab.best(), server.runs('ana'), server.of('ben').name], ['Ana', { 1: 33 }, { 1: 33 }, 'Ben']);
});

test('a browser that still holds one player’s save hands nothing of it to the next', async () => {
  const { server, browser } = world(), shared = browser();
  let tab = shared.open();
  tab.profile.change({ name: 'Ana' });
  tab.save.change({ fov: 100 });
  await shared.google('ana');
  server.down = true;
  tab.fly(LAP, 31);
  await rest();
  tab.close();
  // Ana never signed out. The cookie is Ben's by the time the page opens again.
  server.down = false;
  server.google(shared.jar, 'ben');
  tab = shared.open();
  assert.deepEqual([tab.profile.name, tab.best()], ['Ana', { 1: 31 }], 'the page opens at once with what it has');
  await rest();
  assert.equal(tab.account.id, server.of('ben').id);
  assert.deepEqual([tab.best(), server.runs('ben'), tab.save.settings.fov, server.of('ben').settings], [{}, {}, 68, null]);
  assert.ok(![tab.profile.name, server.of('ben').name].includes('Ana'));
  await shared.google('ana');
  assert.deepEqual([tab.best(), server.runs('ana'), tab.profile.name, tab.save.settings.fov], [{ 1: 31 }, { 1: 31 }, 'Ana', 100]);
});

test('signing out sends the run the server has not heard about, with a connection or without', async () => {
  const { server, browser, clock } = world(), shared = browser(), tab = shared.open();
  await shared.google('ana');
  tab.save.submit(LAP, 35, [], GHOST); // the page has it, the send has not begun
  await tab.account.signOut();
  assert.deepEqual([server.runs('ana'), server.alive(shared.jar)], [{ 1: 35 }, false]);

  await shared.google('ana');
  server.down = true;
  tab.save.change({ sfx: 0.2 });
  await tab.fly(LAP, 32);
  await tab.account.signOut();
  assert.deepEqual([tab.account.id, tab.best(), tab.account.state], [null, {}, 'lost']);
  tab.fly(TOWER, 59); // somebody plays on as a guest
  await clock.pass(1000);
  server.down = false;
  await clock.pass(10 * 60000);
  assert.deepEqual([server.runs('ana'), server.of('ana').settings.sfx, server.alive(shared.jar)], [{ 1: 32 }, 0.2, false]);
  assert.deepEqual([says(tab), tab.best()], [{ state: 'out', why: null, id: null }, { '2b': 59 }]);
  await shared.google('ben');
  assert.deepEqual([server.runs('ben'), server.runs('ana')], [{ '2b': 59 }, { 1: 32 }]);
});

test('leaving without a connection survives closing the page', async () => {
  const { server, browser } = world(), shared = browser();
  let tab = shared.open();
  await shared.google('ana');
  server.down = true;
  await tab.fly(LAP, 32);
  await tab.account.signOut();
  tab.close();
  tab = shared.open();
  assert.deepEqual([tab.account.id, tab.best()], [null, {}]);
  tab.close();
  server.down = false;
  tab = shared.open();
  await rest();
  assert.deepEqual([says(tab), server.runs('ana'), server.alive(shared.jar)], [{ state: 'out', why: null, id: null }, { 1: 32 }, false]);
});

test('a tab closed before the send loses nothing', async () => {
  const { server, browser } = world(), home = browser();
  let tab = home.open();
  await home.google('ana');
  tab.profile.change({ name: 'Late Heron' });
  tab.save.change({ shake: 0.3 });
  tab.save.submit(LAP, 44, [], GHOST);
  tab.close();
  assert.notEqual(server.of('ana').name, 'Late Heron');
  tab = home.open();
  await rest();
  assert.deepEqual([server.of('ana').name, server.of('ana').settings.shake, server.runs('ana')], ['Late Heron', 0.3, { 1: 44 }]);
});

test('changes are gathered for a moment and sent once', async () => {
  const { server, browser, clock } = world(), home = browser(), tab = home.open();
  await home.google('ana');
  const before = server.count('PUT /api/me');
  for (let v = 1; v < 2; v += 0.05) { tab.save.change({ sensitivity: v }); await clock.pass(40); }
  tab.profile.change({ name: 'Ana', color: 4 });
  assert.equal(server.count('PUT /api/me'), before);
  await clock.pass(3000);
  assert.equal(server.count('PUT /api/me'), before + 1);
  assert.deepEqual([server.of('ana').settings.sensitivity.toFixed(2), server.of('ana').color], ['1.95', 4]);
});

test('two devices that are open at once can change different settings', async () => {
  const { server, browser, clock } = world(), pc = browser(), phone = browser(), a = pc.open(), b = phone.open();
  a.save.change({ sfx: 0.5, music: 0.5 });
  await pc.google('ana');
  await phone.google('ana');
  a.save.change({ sfx: 0.2 });
  await clock.pass(3000);
  b.save.change({ music: 0.3 });
  await clock.pass(3000);
  await a.account.sync();
  for (const { sfx, music } of [server.of('ana').settings, a.save.settings, b.save.settings]) assert.deepEqual([sfx, music], [0.2, 0.3]);
});

test('a server that is down at the start is asked again until it is back', async () => {
  const { server, browser, clock } = world(), home = browser();
  let tab = home.open();
  tab.profile.change({ name: 'Ana' });
  await home.google('ana');
  tab.close();
  server.down = true;
  tab = home.open();
  await rest();
  assert.deepEqual([says(tab), tab.profile.name], [{ state: 'lost', why: null, id: 'p1' }, 'Ana']);
  assert.equal(await tab.fly(LAP, 39), null);
  await clock.pass(3600e3);
  assert.ok(server.log.length < 25, `${server.log.length} tries in an hour`);
  server.down = false;
  await clock.pass(300e3);
  assert.deepEqual([tab.account.state, server.runs('ana')], ['in', { 1: 39 }]);

  server.down = true;
  await tab.fly(LAP, 37);
  assert.equal(tab.account.state, 'lost');
  server.down = false;
  tab.ears.online();
  await rest();
  assert.deepEqual([tab.account.state, server.runs('ana')], ['in', { 1: 37 }], 'the browser saying it is online is enough');
});

test('an answer that never comes counts as no connection', async () => {
  const { server, browser, clock } = world();
  server.hold = new Promise(() => {});
  const tab = browser().open();
  await clock.pass(10000);
  assert.equal(tab.account.state, 'asking');
  await clock.pass(11000);
  assert.equal(tab.account.state, 'lost');
});

test('a session that ended elsewhere keeps the player’s things for them alone', async () => {
  const { server, browser, clock } = world(), shared = browser(), tab = shared.open();
  tab.profile.change({ name: 'Ana' });
  await shared.google('ana');
  server.end(shared.jar);
  assert.equal(await tab.fly(LAP, 36), null);
  await clock.pass(3000);
  assert.deepEqual([says(tab), tab.best()], [{ state: 'out', why: 'ended', id: null }, {}]);
  await shared.google('ben');
  assert.deepEqual([server.runs('ben'), tab.best()], [{}, {}]);
  await tab.account.signOut();
  await shared.google('ana');
  assert.deepEqual([server.runs('ana'), tab.best(), tab.profile.name, tab.account.why], [{ 1: 36 }, { 1: 36 }, 'Ana', null]);
});

test('an answer that arrives after signing out does not bring the player back', async () => {
  for (const change of [() => {}, (tab) => tab.profile.change({ name: 'Newer' })]) {
    const { server, browser, clock } = world(), shared = browser(), tab = shared.open();
    tab.profile.change({ name: 'Ana' });
    await shared.google('ana');
    let release;
    change(tab);
    server.hold = new Promise((r) => { release = r; });
    tab.account.sync();
    const flown = tab.fly(LAP, 34);
    await rest();
    const left = tab.account.signOut();
    release();
    server.hold = null;
    await left;
    await flown;
    await clock.pass(5000);
    assert.deepEqual([says(tab), tab.best(), tab.account.places], [{ state: 'out', why: null, id: null }, {}, {}]);
    assert.ok(!['Ana', 'Newer'].includes(tab.profile.name));
    assert.deepEqual([server.runs('ana'), server.of('ana').name, server.alive(shared.jar)], [{ 1: 34 }, change.length ? 'Newer' : 'Ana', false]);
  }
});

test('a setting changed while the first answer is on its way stays changed', async () => {
  const { server, browser, clock } = world(), pc = browser(), a = pc.open();
  a.save.change({ fov: 90, sfx: 0.4 });
  a.profile.change({ name: 'Ana', color: 0 });
  await pc.google('ana');
  let release;
  const phone = browser({ mouse: false });
  server.google(phone.jar, 'ana');
  server.hold = new Promise((r) => { release = r; });
  const b = phone.open();
  await rest();
  b.save.change({ fov: 100 });
  const tint = b.profile.color === 7 ? 6 : 7;
  b.profile.change({ color: tint });
  release();
  server.hold = null;
  await clock.pass(5000);
  assert.deepEqual([b.save.settings.fov, b.save.settings.sfx, b.profile.name, b.profile.color], [100, 0.4, 'Ana', tint]);
  assert.deepEqual([server.of('ana').settings.fov, server.of('ana').name, server.of('ana').color], [100, 'Ana', tint]);

  b.close();
  server.hold = new Promise((r) => { release = r; });
  const again = phone.open();
  await rest();
  again.save.change({ sfx: 0.9 });
  release();
  server.hold = null;
  await clock.pass(5000);
  assert.deepEqual([again.save.settings.sfx, server.of('ana').settings.sfx], [0.9, 0.9]);
});

test('graphics stay on the device', async () => {
  const { server, browser, clock } = world(), pc = browser(), phone = browser(), a = pc.open(), b = phone.open();
  a.save.change({ quality: 'ultra', graphics: { shadows: 'ultra' }, frameLimit: '60', fps: true, autoPreset: 'ultra', autoGPU: 'RTX', autoScale: 1, fov: 80 });
  b.save.change({ quality: 'ultraLow', autoPreset: 'low', autoGPU: 'Mali' });
  await pc.google('ana');
  await phone.google('ana');
  await clock.pass(3000);
  assert.deepEqual(server.of('ana').settings, { fov: 80 });
  const { quality, graphics, frameLimit, fps, autoPreset, autoGPU, fov } = b.save.settings;
  assert.deepEqual([quality, graphics, frameLimit, fps, autoPreset, autoGPU, fov], ['ultraLow', undefined, 'off', false, 'low', 'Mali', 80]);
  await b.account.signOut();
  await phone.google('ben');
  assert.equal(b.save.settings.quality, 'ultraLow', 'nor do they follow the player');
});

test('a run the referee refuses is sent once and kept', async () => {
  const { server, browser, clock } = world(), home = browser();
  let tab = home.open();
  server.believes = ({ value }) => value > 20;
  await home.google('ana');
  assert.deepEqual(await tab.fly(LAP, 12), { refused: true });
  for (let i = 0; i < 3; i++) { await tab.account.sync(); tab.close(); tab = home.open(); await rest(); }
  assert.equal(server.count('POST /api/runs'), 1);
  assert.deepEqual([tab.best(), server.runs('ana'), tab.account.state], [{ 1: 12 }, {}, 'in']);
  assert.deepEqual(await tab.fly(LAP, 45), { better: true, best: 45, place: 1, of: 1 }, 'an honest run still gets its place');
  assert.deepEqual(tab.best(), { 1: 12 });
  server.believes = () => true;
  await clock.pass(WEEK + 1000);
  await tab.account.sync();
  assert.deepEqual(server.runs('ana'), { 1: 12 }, 'after a week the referee may think again');
});

test('a run flown by the autopilot stays on the device', async () => {
  const { server, browser } = world(), home = browser(), tab = home.open();
  await rest();
  tab.fly(LAP, 29, { auto: true });
  await home.google('ana');
  assert.equal(await tab.fly(TOWER, 30, { auto: true }), null);
  await tab.account.sync();
  assert.deepEqual([tab.best(), server.runs('ana'), server.count('POST /api/runs')], [{ 1: 29, '2b': 30 }, {}, 0]);
  await tab.fly(LAP, 50);
  assert.deepEqual([tab.best(), server.runs('ana')], [{ 1: 50, '2b': 30 }, { 1: 50 }], 'any flown run counts for more');
  await tab.fly(LAP, 28, { auto: true });
  assert.equal(tab.best()[1], 50, 'and the autopilot cannot take its place');
});

test('an old Endless record has no ghost to check, so it is kept and not sent', async () => {
  const { server, browser } = world(), home = browser(), tab = home.open();
  tab.save.submit(STORM, 8000, [], null);
  await home.google('ana');
  assert.deepEqual([tab.best(), server.count('POST /api/runs')], [{ 4: 8000 }, 0]);
  await tab.fly(STORM, 4000);
  assert.deepEqual([tab.best(), server.runs('ana')], [{ 4: 8000 }, { 4: 4000 }]);
});

test('play and signing in work with a full or blocked storage', async () => {
  for (const options of [{ full: true }, { blocked: true }]) {
    const { server, browser, clock } = world(), home = browser({ storage: makeStorage(options) }), tab = home.open();
    tab.profile.change({ name: 'Ana' });
    tab.save.change({ fov: 77 });
    tab.fly(LAP, 40); tab.fly(TOWER, 60);
    assert.deepEqual([tab.profile.name, tab.save.settings.fov, tab.best()], ['Ana', 77, { 1: 40, '2b': 60 }]);
    await home.google('ana');
    await clock.pass(3000);
    assert.deepEqual([server.of('ana').name, server.of('ana').settings.fov, server.runs('ana')], ['Ana', 77, { 1: 40, '2b': 60 }]);
    await tab.account.signOut();
    assert.deepEqual([says(tab), tab.best()], [{ state: 'out', why: null, id: null }, {}]);
    await home.google('ben');
    assert.deepEqual([server.runs('ben'), tab.best()], [{}, {}]);
  }
});

test('two tabs: runs from both count, and leaving in one leaves in the other', async () => {
  const { server, browser } = world(), shared = browser(), one = shared.open(), two = shared.open();
  one.profile.change({ name: 'Ana' });
  await shared.google('ana');
  assert.deepEqual([one.account.state, two.account.state, two.profile.name, server.of('ana').name], ['in', 'in', 'Ana', 'Ana']);
  await Promise.all([one.fly(LAP, 40), two.fly(TOWER, 60)]);
  await Promise.all([one.account.sync(), two.account.sync()]);
  assert.deepEqual([server.runs('ana'), one.best(), two.best()], [{ 1: 40, '2b': 60 }, { 1: 40, '2b': 60 }, { 1: 40, '2b': 60 }]);
  two.save.change({ fov: 90 });
  one.save.change({ ...one.save.settings, music: 0.2 });
  assert.deepEqual([one.save.settings.fov, one.save.settings.music], [90, 0.2], 'a tab does not undo what another one changed');
  await one.account.signOut();
  await rest();
  for (const tab of [one, two]) assert.deepEqual([says(tab), tab.best()], [{ state: 'out', why: null, id: null }, {}]);
  assert.equal(server.of('ana').settings.fov, 90);
});

test('a tab that missed who signed in cannot file its run under the wrong name', async () => {
  const { server, browser, clock } = world(), shared = browser(), old = shared.open();
  old.profile.change({ name: 'Ana' });
  await shared.google('ana');
  old.channels.length = 0; // it hears of nothing
  server.google(shared.jar, 'ben');
  const fresh = shared.open();
  await rest();
  assert.equal(fresh.account.id, server.of('ben').id);
  assert.equal(await old.fly(LAP, 31), null);
  old.save.submit(TOWER, 52, [], GHOST);
  assert.deepEqual([server.runs('ben'), fresh.best()], [{}, {}]);
  assert.equal(await old.account.erase(), false, 'nor erase somebody else’s account');
  await clock.pass(10000);
  assert.deepEqual([old.account.id, old.best(), server.runs('ben')], [server.of('ben').id, {}, {}]);
  await fresh.account.signOut();
  await shared.google('ana');
  assert.deepEqual(server.runs('ana'), { 1: 31, '2b': 52 });
});

test('merging gives the same result wherever it was cut off, and when it runs again', async () => {
  const play = async (cut) => {
    const { server, browser, clock } = world(), pc = browser(), phone = browser();
    const a = pc.open();
    a.profile.change({ name: 'Ana', color: 1 });
    a.save.change({ fov: 90 });
    a.fly(LAP, 40); a.fly(STORM, 3000);
    await pc.google('ana');
    a.close();
    let b = phone.open();
    b.save.change({ touchOpacity: 0.4 });
    b.fly(LAP, 38); b.fly(TOWER, 55); b.fly(STORM, 2000);
    await rest();
    const from = server.log.length;
    server.cut = cut && { at: from + cut.at, after: cut.after };
    await phone.google('ana');
    b.close();
    b = phone.open();
    await clock.pass(3000);
    const steps = server.log.length - from;
    await b.account.sync();
    const { name, color, settings } = server.of('ana');
    return { steps, end: { name, color, settings, runs: server.runs('ana'), page: [b.profile.name, b.profile.color, b.save.settings.fov, b.save.settings.touchOpacity, b.best()] } };
  };
  const whole = await play();
  assert.deepEqual(whole.end, {
    name: 'Ana', color: 1, settings: { fov: 90, touchOpacity: 0.4 }, runs: { 1: 38, '2b': 55, 4: 3000 },
    page: ['Ana', 1, 90, 0.4, { 1: 38, '2b': 55, 4: 3000 }],
  });
  assert.ok(whole.steps >= 4);
  for (let at = 1; at <= whole.steps; at++) for (const after of [false, true]) assert.deepEqual((await play({ at, after })).end, whole.end, `cut ${after ? 'after' : 'before'} request ${at}`);
});

test('signing out gives the same result wherever it was cut off', async () => {
  for (let at = 1; at <= 4; at++) for (const after of [false, true]) {
    const { server, browser, clock } = world(), shared = browser();
    let tab = shared.open();
    tab.profile.change({ name: 'Ana' });
    await shared.google('ana');
    tab.save.submit(LAP, 35, [], GHOST);
    tab.profile.change({ color: 6 });
    server.cut = { at: server.log.length + at, after };
    await tab.account.signOut();
    tab.close();
    tab = shared.open();
    await clock.pass(5000);
    const where = `cut ${after ? 'after' : 'before'} request ${at}`;
    assert.deepEqual([says(tab), tab.best(), server.alive(shared.jar)], [{ state: 'out', why: null, id: null }, {}, false], where);
    await shared.google('ben');
    assert.deepEqual([server.runs('ben'), tab.best()], [{}, {}], where);
    await tab.account.signOut();
    await shared.google('ana');
    assert.deepEqual([server.runs('ana'), server.of('ana').color, tab.best(), tab.profile.name], [{ 1: 35 }, 6, { 1: 35 }, 'Ana'], where);
  }
});

test('erasing the account leaves the times in this browser', async () => {
  for (const cut of [false, true]) {
    const { server, browser, clock } = world(), home = browser(), tab = home.open(), other = home.open();
    tab.profile.change({ name: 'Ana' });
    await tab.fly(LAP, 40);
    await home.google('ana');
    if (cut) server.cut = { at: server.log.length + 2, after: true }; // it is done, but the answer is lost
    assert.equal(await tab.account.erase(), !cut);
    await clock.pass(5000);
    assert.equal(server.people.size, 0);
    for (const each of [tab, other]) assert.deepEqual([says(each), each.profile.name, each.best()], [{ state: 'out', why: null, id: null }, 'Ana', { 1: 40 }]);
  }
  const { server, browser } = world(), home = browser(), tab = home.open();
  await home.google('ana');
  server.down = true;
  assert.equal(await tab.account.erase(), false);
  server.down = false;
  await tab.account.sync();
  assert.deepEqual([tab.account.state, server.people.size], ['in', 1], 'and an erase that never arrived has not happened');
});

test('Google opens in a small window for a mouse, and in this tab on touch or when windows are blocked', async () => {
  const { server, browser } = world();
  const mouse = browser().open(), touch = browser({ mouse: false }).open(), blocked = browser({ blocksWindows: true }).open();
  await rest();
  for (const tab of [mouse, touch, blocked]) await tab.account.signIn('board-3');
  assert.deepEqual([mouse.windows, mouse.went], [['/api/auth/google?to=popup'], null]);
  assert.deepEqual([touch.windows, touch.went], [[], '/api/auth/google?to=board-3']);
  assert.equal(blocked.went, '/api/auth/google?to=board-3');

  mouse.channels[0].onmessage({ data: 'not-signed-in' });
  assert.deepEqual(says(mouse), { state: 'out', why: 'google', id: null });
  await mouse.account.signIn();
  assert.equal(mouse.account.why, null, 'a new try starts clean');
  const back = browser({ mouse: false }).open('?open=profile&signin=no');
  await rest();
  assert.deepEqual(says(back), { state: 'out', why: 'google', id: null });
  server.down = true;
  await back.account.sync();
  await back.account.signIn();
  assert.equal(back.went, null, 'without a connection the game stays on the screen');
});

test('signing in again right after leaving without a connection ends the old session first', async () => {
  const { server, browser } = world(), shared = browser({ mouse: false }), tab = shared.open();
  await shared.google('ana');
  server.down = true;
  await tab.fly(LAP, 30);
  await tab.account.signOut();
  server.down = false;
  await tab.account.signIn();
  assert.deepEqual([server.alive(shared.jar), server.runs('ana'), tab.went], [false, { 1: 30 }, '/api/auth/google?to=profile']);
  await shared.google('ana');
  assert.deepEqual([tab.account.state, tab.best()], ['in', { 1: 30 }]);
});

test('signing in while the last session is still being ended does not end the new one', async () => {
  for (const waitsAt of ['GET /api/me', 'POST /api/runs']) {
    const { server, browser } = world(), shared = browser(), tab = shared.open();
    await shared.google('ana');
    let release;
    const hold = () => { server.hold = new Promise((r) => { release = r; }); };
    hold();
    tab.save.submit(LAP, 35, [], GHOST);
    const left = tab.account.signOut();
    await rest();
    while (server.log.at(-1) !== waitsAt) { const go = release; hold(); go(); await rest(); }
    const back = shared.google('ana');
    release();
    server.hold = null;
    await left; await back; await rest();
    assert.deepEqual([tab.account.state, server.alive(shared.jar), tab.best(), server.runs('ana')], ['in', true, { 1: 35 }, { 1: 35 }], waitsAt);
  }
});

test('a run flown on one player’s page does not go to whoever turns out to be signed in', async () => {
  const { server, browser } = world(), shared = browser();
  let tab = shared.open(), release;
  await shared.google('ana');
  tab.close();
  server.google(shared.jar, 'ben');
  server.hold = new Promise((r) => { release = r; });
  tab = shared.open();
  const flown = tab.fly(LAP, 34);
  release();
  server.hold = null;
  assert.equal(await flown, null);
  assert.deepEqual([server.runs('ben'), tab.best()], [{}, {}]);
  await shared.google('ana');
  assert.deepEqual(server.runs('ana'), { 1: 34 });
});

test('signing in through this tab reaches the tabs that were open already', async () => {
  const { server, browser } = world(), shared = browser({ mouse: false }), old = shared.open(), gone = shared.open();
  await rest();
  old.fly(LAP, 40);
  gone.close();
  server.google(shared.jar, 'ana');
  shared.open('?open=profile');
  await rest();
  assert.deepEqual([says(old), old.best()], [{ state: 'in', why: null, id: 'p1' }, { 1: 40 }]);
});

test('a server without sign-in is told apart from one that is down', async () => {
  const { server, browser, clock } = world();
  server.signIn = false;
  const tab = browser().open();
  await rest();
  assert.equal(tab.account.state, 'none');
  server.instead = [200, '<!DOCTYPE html>'];
  const plain = browser().open();
  await rest();
  assert.equal(plain.account.state, 'none', 'a host that answers everything with the page');
  const asked = server.log.length;
  await clock.pass(3600e3);
  assert.equal(server.log.length, asked, 'nobody keeps asking there');

  Object.assign(server, { signIn: true, instead: null });
  const home = browser();
  let known = home.open();
  await known.fly(LAP, 40);
  await home.google('ana');
  known.close();
  for (const instead of [[503, '<html>'], [200, '<html>Welcome to the hotel'], [404, { error: 'nothing' }]]) {
    server.instead = instead;
    known = home.open();
    await rest();
    assert.deepEqual([says(known), known.best()], [{ state: 'lost', why: null, id: 'p1' }, { 1: 40 }], `${instead}`);
    known.close();
  }
});

test('too many requests waits as long as the server says', async () => {
  const { server, browser, clock } = world(), home = browser(), tab = home.open();
  await home.google('ana');
  server.often = true;
  assert.equal(await tab.fly(LAP, 40), null);
  assert.equal(tab.account.state, 'in');
  const sent = server.log.length;
  server.often = false;
  await clock.pass(29000);
  assert.equal(server.log.length, sent);
  await clock.pass(2000);
  assert.deepEqual(server.runs('ana'), { 1: 40 });
});

test('a finished run tries a lost line again at once', async () => {
  const { server, browser } = world(), home = browser(), tab = home.open();
  await home.google('ana');
  server.down = true;
  assert.equal(await tab.fly(LAP, 40), null);
  server.down = false;
  assert.deepEqual(await tab.fly(LAP, 42), { better: false, best: 40, place: 1, of: 1 });
});

test('a finished run answers with its place, and a board can be read', async () => {
  const { server, browser } = world(), pc = browser(), phone = browser(), a = pc.open(), b = phone.open();
  const heard = [];
  await pc.google('ana');
  await phone.google('ben');
  a.account.listen((what) => heard.push(what));
  await b.fly(LAP, 35);
  assert.deepEqual(await a.fly(LAP, 38), { better: true, best: 38, place: 2, of: 2 });
  assert.deepEqual(await a.fly(LAP, 44), { better: false, best: 38, place: 2, of: 2 });
  assert.deepEqual([a.account.placeOf(LAP), a.account.placeOf(TOWER)], [{ place: 2, of: 2 }, null]);
  assert.ok(heard.includes('places'));
  assert.equal((await a.account.board(LAP)).rows.length, 2);
  await a.account.signOut();
  assert.equal(await a.account.board(LAP), null, 'only signed-in players see it');
  assert.ok(heard.includes('state'));
  assert.equal(server.count('GET /api/board/1'), 1);
});

// Two people, two computers, tabs left open, lines that break, sessions that end. Every run has a time of its own, so
// it can be followed wherever it goes. What a guest did belongs to the first player it reaches, and to nobody after that.
test('whatever happens in whatever order, no run or name is lost or ends up with somebody else', async () => {
  const lucky = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const seen = { runs: 0, guests: 0, signIns: 0 };
  for (let seed = 1; seed <= (Number(process.env.WORLDS) || 300); seed++) {
    const random = lucky(seed), any = (list) => list[Math.floor(random() * list.length)], steps = [];
    const { server, browser, clock } = world(), homes = [browser(), browser()].map((b) => ({ ...b, tabs: [b.open()], b }));
    const runs = [], names = new Map(), fail = (what) => `seed ${seed}: ${what}\n${steps.join('\n')}`;
    let n = 0;
    const idOf = (who) => server.of(who)?.id;
    const belongs = (id, name, held, where) => {
      for (const run of runs) if (held[run.slot] === run.best) {
        run.flier ??= id;
        assert.equal(run.flier, id, fail(`${where} has the run ${run.best} of ${run.flier}`));
      }
      if (!names.has(name)) return;
      if (names.get(name) === null) names.set(name, id);
      assert.equal(names.get(name), id, fail(`${where} has ${name}, the name of ${names.get(name)}`));
    };
    const check = () => {
      for (const who of server.people.keys()) belongs(idOf(who), server.of(who).name, server.runs(who), who);
      for (const { tabs } of homes) for (const tab of tabs) belongs(tab.account.id, tab.profile.name, tab.best(), `the page of ${tab.account.id}`);
    };
    const acts = {
      fly(home, tab) {
        const course = any(COURSES), value = (course.endless ? 1000 : 30) + ++n / 64 + Math.floor(random() * 20);
        assert.ok(n < 64, 'or two runs could have the same time');
        runs.push({ flier: tab.account.id, slot: slotOf(course), endless: course.endless, best: value });
        seen.runs++;
        if (tab.account.id === null) seen.guests++;
        tab.fly(course, value);
      },
      rename(home, tab) {
        const name = `Name ${++n}`;
        names.set(name, tab.account.id);
        tab.profile.change({ name });
      },
      tune(home, tab) { tab.save.change({ fov: 60 + Math.floor(random() * 50) }); },
      async google(home, tab) {
        if (server.down || tab.account.id !== null || tab.account.state === 'asking') return;
        await tab.account.signIn();
        seen.signIns++;
        await home.google(any(['ana', 'ben']));
      },
      leave(home, tab) { tab.account.signOut(); },
      close(home, tab) { tab.close(); home.tabs.splice(home.tabs.indexOf(tab), 1); },
      open(home) { if (home.tabs.length < 3) home.tabs.push(home.open()); },
      down() { server.down = true; },
      up() { server.down = false; },
      cut() { server.cut = { at: server.log.length + 1 + Math.floor(random() * 3), after: random() < 0.5 }; },
      end(home) { server.end(home.jar); },
      wait: () => clock.pass(any([100, 2000, 20000])),
    };
    const odds = ['fly', 'fly', 'fly', 'rename', 'tune', 'google', 'google', 'google', 'leave', 'leave', 'close', 'open', 'open', 'down', 'up', 'up', 'cut', 'end', 'wait', 'wait'];
    for (let i = 0; i < 40; i++) {
      const at = Math.floor(random() * 2), home = homes[at], act = any(odds), tab = any(home.tabs);
      if (!tab && !['open', 'down', 'up', 'wait', 'end'].includes(act)) continue;
      steps.push(`${act} at ${at} tab ${home.tabs.indexOf(tab)} (${tab?.account.state}, ${tab?.account.id})`);
      await acts[act](home, tab);
      if (random() < 0.7) await rest();
      check();
    }
    // At last the line is good, and both of them sign in everywhere.
    Object.assign(server, { down: false, cut: null });
    for (const who of ['ana', 'ben', 'ana', 'ben']) for (const home of homes) {
      if (!home.tabs.length) home.tabs.push(home.open());
      await clock.pass(400000);
      const tab = home.tabs[0];
      await tab.account.signOut();
      await home.google(who);
      await clock.pass(5000);
      assert.equal(tab.account.id, idOf(who), fail(`${who} cannot get in`));
    }
    check();
    for (const { flier, slot, endless, best } of runs) {
      const reached = [...server.people.values()].filter(({ id }) => flier === null || id === flier).some(({ runs: held }) => held[slot] && (endless ? held[slot].best >= best : held[slot].best <= best));
      assert.ok(reached, fail(`the run ${best} of ${flier} is gone`));
    }
  }
  assert.ok(seen.runs > 1200 && seen.guests > 500 && seen.runs - seen.guests > 400 && seen.signIns > 500, JSON.stringify(seen));
});
