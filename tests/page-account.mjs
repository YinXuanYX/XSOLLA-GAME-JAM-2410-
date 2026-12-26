// A page as far as the account goes: what src/game/ keeps in the browser, and the real server at the other end of the line.
import { Account } from '../src/game/account.js';
import { Profile } from '../src/game/profile.js';
import { Save } from '../src/game/save.js';
import { Wallet } from '../src/game/wallet.js';
import { COURSE_LIST } from '../src/world/courses.js';

export function makeStorage() {
  const kept = new Map();
  return { kept, getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => { kept.set(key, value); }, removeItem: (key) => { kept.delete(key); } };
}

// `browser` is one from accounts-kit.mjs. `tabs` share their storage and hear each other. `line.down` cuts the connection.
export function openPage(browser, { storage = makeStorage(), tabs = [], site = browser.site } = {}) {
  const line = { down: false, asked: [] }, channels = [], timers = new Set();
  const page = {
    location: { search: '', assign: () => {} }, open: () => ({}), addEventListener: () => {},
    BroadcastChannel: class {
      constructor() { channels.push(this); }
      postMessage(data) { for (const tab of tabs) if (tab.channels !== channels) for (const c of tab.channels) queueMicrotask(() => c.onmessage?.({ data })); }
    },
  };
  const clock = {
    now: () => Date.now() + (site?.skew ?? 0),
    set: (run, ms) => { const timer = setTimeout(() => { timers.delete(timer); run(); }, ms); timers.add(timer); return timer; },
    clear: (timer) => { timers.delete(timer); clearTimeout(timer); },
  };
  const fetch = async (url, { method, headers, body }) => {
    line.asked.push(`${method} ${url}`);
    if (line.down) throw new TypeError('Failed to fetch');
    const { status, json, headers: said } = await browser.ask(method, url, { headers, body });
    return { status, headers: { get: (name) => said[name] ?? null }, json: async () => json };
  };
  const save = new Save(storage), profile = new Profile(storage), account = new Account({ save, profile, courses: COURSE_LIST, page, storage, clock, fetch, wallet: new Wallet({ storage, now: clock.now, endless: site?.endless }) });
  const tab = { save, profile, account, wallet: account.wallet, storage, line, channels, close: () => { for (const timer of timers) clearTimeout(timer); timers.clear(); tabs.splice(tabs.indexOf(tab), 1); } };
  tabs.push(tab);
  return tab;
}
