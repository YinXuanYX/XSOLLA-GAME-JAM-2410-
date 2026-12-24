const here = () => { try { return globalThis.localStorage ?? null; } catch { return null; } };
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// One key of the browser's storage, and whoever wants to know when it changes. Another tab may have written since we
// last looked, so every change starts from what is there now. What cannot be stored lives on in memory.
export class Kept {
  #key;
  #storage;
  #held = null;
  #shown = {};
  #ears = new Set();

  constructor(key, storage = here()) {
    this.#key = key;
    this.#storage = storage;
  }

  // `ear` gets the name of what changed. Returns a function that stops it.
  listen(ear) {
    this.#ears.add(ear);
    return () => this.#ears.delete(ear);
  }

  tell(what) { for (const ear of this.#ears) ear(what); }

  read() {
    if (this.#held) return this.#held;
    try {
      const all = JSON.parse(this.#storage.getItem(this.#key));
      return all && typeof all === 'object' ? all : {};
    } catch { return {}; }
  }

  edit(change) {
    const all = this.read(), answer = change(all);
    try {
      this.#storage.setItem(this.#key, JSON.stringify(all));
      this.#held = null;
    } catch { this.#held = all; /* full, or private mode: play on without saving */ }
    this.show(all);
    return answer;
  }

  // `view` puts `all` on the page and returns, by name, what a listener could notice.
  show(all) {
    const last = this.#shown;
    this.#shown = Object.fromEntries(Object.entries(this.view(all)).map(([what, value]) => [what, JSON.stringify(value)]));
    for (const what of Object.keys(this.#shown)) if (this.#shown[what] !== last[what]) this.tell(what);
  }
}

// Ours where it changed since `base`, theirs otherwise. What they never had comes from us.
function settle(ours, base, theirs) {
  const changed = (key) => Object.hasOwn(ours, key) && Object.hasOwn(base ?? {}, key) && !same(ours[key], base[key]);
  const kept = Object.entries(theirs).filter(([key]) => !changed(key));
  return { ...ours, ...Object.fromEntries(kept) };
}

// Facts that belong to one player at a time. `owner` is whose they are, null for a guest. `heard` is the server's copy as
// we last knew it, so a fact that differs from it is news to the server. `away` is what other players left in this browser.
// It all sits in one key and is written in one go, so a page that is cut off cannot mix two players up.
//
// A kind of fact says how it is kept: `pick(part)` and `put(part, facts)` read and write it, `said(player)` finds it in the
// server's answer, `mine` is what the page shows, `plain` is what nobody chose, `pack(facts, keys)` is what a PUT looks like.
// `recall(heard)` reads what an older version of the page heard.
export class Owned extends Kept {
  owner = null;
  heard = undefined;
  plain = {};

  // The part of `all` that is this player's. A guest's things belong to whoever has the browser now.
  part(all, id) { return id === null || id === (all.owner ?? null) ? all : ((all.away ??= {})[id] ??= {}); }

  // Another tab may have given the browser to somebody else.
  refresh() {
    const all = this.read();
    this.owner = all.owner ?? null;
    this.show(all);
  }

  // Gives the browser to a player, or to a new guest. What the last player had is put away and comes back with them.
  turn(id, courses) {
    if ((this.read().owner ?? null) === id) return this.refresh();
    this.edit((all) => this.hand(all, id, courses));
  }

  hand(all, id) {
    this.owner = id;
    const from = all.owner ?? null;
    if (from === id) return;
    const mine = this.pick(all), { [id]: back = {}, ...away } = all.away ?? {};
    if (from !== null) this.put(away[from] = { heard: all.heard }, mine);
    // Whoever signs in takes over from a guest, but never from another player.
    this.put(all, { ...(from === null ? mine : this.after(mine, id)), ...this.pick(back) });
    Object.assign(all, { owner: id ?? undefined, heard: back.heard, away });
  }

  // Brings our copy and the server's together. Answers with what the server still lacks, and with what we hold now.
  // turn: this player has the browser from here on. asked: what a guest had when we asked. sent: what `player` answers to.
  meet(player, { turn = false, asked, sent, courses } = {}) {
    return this.edit((all) => {
      const guest = (all.owner ?? null) === null;
      if (turn) this.hand(all, player.id, courses);
      const part = this.part(all, player.id), theirs = this.said(player);
      const facts = settle(this.pick(part), sent ?? this.recall(part.heard) ?? (turn && guest ? asked : undefined), theirs);
      this.put(part, facts);
      part.heard = theirs;
      this.join(part, player, courses);
      return { owed: this.owe(facts, theirs), held: { ...this.plain, ...facts } };
    });
  }

  // After signing out only what the server does not have stays behind.
  forget(player, courses) {
    this.edit((all) => {
      const part = all.away?.[player.id];
      if (!part) return;
      const settled = !this.#news(this.pick(part), this.recall(part.heard)).length;
      if (settled) { this.put(part, {}); delete part.heard; }
      if (this.empty(part, player, courses) && settled) delete all.away[player.id];
    });
  }

  // The account is gone. What is on the page stays, as a guest's.
  disown() {
    this.edit((all) => {
      this.owner = null;
      delete all.owner;
      delete all.heard;
    });
  }

  get unsaid() { return this.owner !== null && Object.keys(this.owe(this.mine, this.heard)).length > 0; }

  owe(facts, heard) {
    const keys = this.#news(facts, heard);
    return keys.length ? this.pack(facts, keys, heard) : {};
  }

  // A fact the server never had is only news when somebody chose it. Else the first device to sign in would settle
  // everything it never touched, and overrule what was set up on the second.
  #news(facts, heard = {}) { return Object.keys(facts).filter((key) => !same(facts[key], Object.hasOwn(heard, key) ? heard[key] : this.plain[key])); }

  recall(heard) { return heard; }
  join() {}
  empty() { return true; }
}
