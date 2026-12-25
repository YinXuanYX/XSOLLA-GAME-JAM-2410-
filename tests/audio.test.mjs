import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { AudioEngine } from '../src/audio/AudioEngine.js';
import { Effects } from '../src/audio/effects.js';
import { SOUNDS, TRACKS } from '../src/audio/library.js';
import { Music } from '../src/audio/music.js';
import { gateNote, keyAt, moteNote } from '../src/audio/scale.js';

const PLACES = ['menu', 'dawn', 'storm', 'night', 'neon', 'ember', 'tide', 'cosmos', 'gorge', 'candy', 'clock', 'home'];
const KEYS = Array.from({ length: 12 }, (_, key) => key);
// The five notes of a major pentatonic, written out by hand: C D E G A.
const inKey = (key, midi) => [0, 2, 4, 7, 9].includes((midi - key + 120) % 12);

const CALLS = [
  ['cityRise'], ['clashCharge', 2], ['clash', 1], ['breach'],
  ['setMood', 'dawn'], ['setMood', 'nowhere'], ['setVolumes', { master: 0.5, music: 0.2, sfx: 1 }], ['setVolumes', {}], ['setVolumes'], ['setBudget', 1],
  ['update', 1 / 60, { speed: 40, flow: 0.5, left: true, right: false, altitude: 50, state: 'running' }],
  ['update', NaN, { speed: NaN, state: 'nonsense' }], ['update', 0.016],
  ['hookFire', 'left'], ['hookHit', 'right', { sync: true }], ['hookHit', 'left'], ['hookRelease', 'left', 40],
  ['gate', 0, 10], ['mote', 3], ['burst'], ['nearMiss', 0.5], ['crash'], ['fall'], ['respawn'], ['finish', 'gold'],
  ['thunder', 0.5, 400], ['toll', 300], ['uiMove'], ['uiSelect'], ['count', 3], ['count', 0], ['launch'], ['tow'], ['slingshot'], ['relic'], ['drawTick', 0.5],
  ['item', 'gale'], ['useItem', 'bolt', 0.4], ['struck', 'bolt'], ['blocked'], ['hit'], ['place', true], ['place', false], ['lastCall'], ['podium', 1], ['podium'],
  ['windup', 0.6], ['windup'], ['swing', 1, true], ['swing', NaN], ['slap'], ['dodge', 0.7], ['dodge'],
  ['pad', 'strings', 2], ['pad'], ['zip', 'left'], ['zip'], ['fling', 'right'], ['fling'],
  ['paid', 40], ['paid'], ['bought', 3], ['bought'], ['invited'], ['news'],
];

const ITEMS = ['gale', 'bolt', 'pulse', 'ward'];
const EFFECTS = [
  ['cityRise'], ['clashCharge', 2], ['clashCharge', NaN], ['clash', 1], ['clash', NaN], ['breach'],
  ...['left', 'right', undefined].flatMap((side) => [['hookFire', side], ['hookHit', side, true], ['hookHit', side, false], ...[0, 80, NaN].map((speed) => ['hookRelease', side, speed])]),
  ['gate', 0, 12], ['gate', 11, 12], ['gate', NaN, 0], ['mote', 0], ['mote', 1e6], ['burst'], ['nearMiss', 1], ['nearMiss', NaN], ['crash'], ['fall'], ['respawn'],
  ['thunder', 0, 100], ['thunder', 2, 1500], ['thunder', NaN, NaN], ['toll', 0], ['toll', 9000], ['toll', NaN], ['uiMove'], ['uiSelect'], ['cheer', 0.5],
  ...[3, 2, 1, 0, NaN].map((n) => ['count', n]), ['launch'], ['tow'], ['slingshot'], ['relic'], ['blocked'], ['hit'], ['place', true], ['place', false], ['lastCall'],
  ...[0, 0.5, 1, 7, NaN].map((progress) => ['drawTick', progress]),
  ...[0, 0.5, 1, -3, NaN, undefined].flatMap((near) => [['windup', near], ['swing', near], ['swing', near, true], ['swing', near, false], ['dodge', near]]), ['slap'],
  ...['drum', 'toaster', 'strings', 'jet', undefined].flatMap((kind) => [['pad', kind, 0], ['pad', kind, 4], ['pad', kind, NaN]]), ...['left', 'right', undefined].flatMap((side) => [['zip', side], ['fling', side]]),
  ...[0, 1, 75, 400, 1e6, -5, NaN, undefined].map((amount) => ['paid', amount]), ...[0, 1, 2, 3, 9, -1, NaN, undefined].map((rank) => ['bought', rank]), ['invited'], ['news'],
  ...[...ITEMS, 'unknown', undefined].flatMap((kind) => [['item', kind], ['struck', kind], ...[0, 0.5, 1, -3, undefined].map((near) => ['useItem', kind, near])]),
];

// Stands in for the browser's half and writes down what it is asked to play.
function recorder(key = 2) {
  const played = [];
  const ducks = [];
  const mixer = {
    context: { currentTime: 10 },
    bank: { note: (name, midi) => ({ name, midi }), exact: (name, take) => ({ name, take }) },
    play: (source, options = {}) => played.push({ ...(source.name ? source : { name: source }), ...options }),
    duck: (depth, hold, recover) => ducks.push({ depth, hold, recover }),
  };
  return { played, ducks, effects: new Effects(mixer, { key }, () => 0.5) };
}

const heard = (method, ...args) => {
  const { played, effects } = recorder();
  effects[method](...args);
  return played;
};

test('every method is a silent no-op without an AudioContext, before and after unlock', () => {
  assert.equal(globalThis.AudioContext, undefined);
  const engine = new AudioEngine();
  for (const pass of ['locked', 'unlocked']) {
    for (const [method, ...args] of CALLS) assert.doesNotThrow(() => engine[method](...args), `${method} while ${pass}`);
    engine.unlock();
    engine.unlock();
  }
});

test('every sound and song the game asks for is in public/audio, and nothing else is', () => {
  const files = (folder) => readdirSync(new URL(`../public/audio/${folder}`, import.meta.url)).sort();
  const sounds = Object.entries(SOUNDS).flatMap(([name, { takes, notes }]) => (notes ?? Array.from({ length: takes }, (_, i) => i + 1)).map((n) => `${name}-${n}.mp3`));
  assert.deepEqual(files('sfx'), sounds.sort());
  assert.deepEqual(files('music'), Object.keys(TRACKS).map((name) => `${name}.mp3`).sort());
  for (const mood of PLACES) assert.ok(TRACKS[mood], `${mood} has a song`);
});

test('the composer and every song are credited', () => {
  const credits = readFileSync(new URL('../CREDITS.md', import.meta.url), 'utf8');
  assert.match(credits, /Scott Buckley/);
  assert.match(credits, /creativecommons\.org\/licenses\/by\/4\.0/);
  for (const { title } of Object.values(TRACKS)) assert.ok(credits.includes(`[${title}]`), title);
});

test('effects only use sounds that exist, stay in key, and stay finite and few, whatever they are given', () => {
  for (const key of KEYS) for (const [method, ...args] of EFFECTS) {
    const { played, effects } = recorder(key);
    effects[method](...args);
    const call = `${method} ${args} in ${key}`;
    assert.ok(played.length > 0 && played.length <= 7, `${call} uses ${played.length} voices`);
    for (const { name, midi, gain, at = 10, rate = 1, filter = 1000, verb = 0 } of played) {
      assert.ok(SOUNDS[name], `${call} asks for ${name}`);
      assert.ok([gain, at, rate, filter, verb].every(Number.isFinite) && gain > 0 && gain <= 2 && at >= 10 && at < 13, `${call} ${name}`);
      if (midi !== undefined) assert.ok(inKey(key, midi) && midi >= 48 && midi <= 108, `${call} ${name} ${midi}`);
    }
  }
});

test('the rarer something is, the more there is in its fanfare, and more coins ring for more of them', () => {
  const size = (played) => played.reduce((sum, { gain }) => sum + gain, 0), fanfares = [0, 1, 2, 3].map((rank) => heard('bought', rank));
  fanfares.slice(1).forEach((played, i) => assert.ok(size(played) > size(fanfares[i]), `${i + 1}`));
  assert.ok(fanfares[3].some(({ name }) => name === 'boom') && !fanfares[2].some(({ name }) => name === 'boom'));
  const coins = [10, 40, 80, 175, 9999].map((amount) => heard('paid', amount).length);
  assert.deepEqual(coins, [3, 4, 5, 7, 7]);
});

test('the two arena swings converge in time for contact, including a late warning', () => {
  for (const duration of [0.2, 0.75, 2.1]) {
    const [left, right] = heard('clashCharge', duration);
    assert.ok(left.pan < 0 && right.pan > 0);
    for (const sound of [left, right]) {
      assert.equal(sound.at, 10);
      assert.equal(sound.panTo, 0);
      assert.equal(sound.length, duration);
      assert.ok(sound.rate * duration >= 0.44 && sound.rate * duration <= 0.51);
    }
  }
});

test('the clash has a sharp attack and a rolling tail, falling off at distance', () => {
  const [near, far] = [1, 0.25].map((strength) => heard('clash', strength));
  assert.equal(heard('clash', 0).length, 0);
  assert.equal(near[0].name, 'clang');
  assert.ok(near.some(sound => sound.name === 'crowd' && sound.at > 10));
  assert.equal(near.at(-1).name, 'thunder');
  assert.ok(near.at(-1).at > 10 && near.at(-1).release > 1);
  assert.ok(near.every(({ gain }, i) => gain > far[i].gain));
  assert.ok(near[0].filter > far[0].filter);
});

test('gates never step down and end clearly higher', () => {
  for (const key of KEYS) for (const total of [6, 12, 20]) {
    const notes = Array.from({ length: total }, (_, i) => gateNote(key, i, total));
    notes.forEach((midi, i) => assert.ok(inKey(key, midi) && (i === 0 || midi >= notes[i - 1])));
    assert.ok(notes.at(-1) >= notes[0] + 7);
  }
});

test('motes climb and then stay near the top', () => {
  for (const key of KEYS) {
    const notes = Array.from({ length: 60 }, (_, i) => moteNote(key, i));
    for (const midi of notes) assert.ok(inKey(key, midi));
    for (let i = 1; i < 7; i++) assert.ok(notes[i] > notes[i - 1]);
    assert.ok(Math.min(...notes.slice(20)) >= notes[3]);
  }
});

test('odd gate and mote numbers still give a note', () => {
  for (let gate = 0; gate < 50; gate++) assert.ok(inKey(4, gateNote(4, gate, 0)), 'an endless run has no total');
  for (const odd of [-1, NaN, undefined, 1e6, 2.5]) assert.ok(inKey(4, gateNote(4, odd, 10)) && inKey(4, moteNote(4, odd)));
});

test('the bells follow a song through its key changes', () => {
  const keys = [[0, 4], [24, 7], [31, 9]];
  assert.deepEqual([0, 23.9, 24, 30, 31, 500].map((s) => keyAt(keys, s)), [4, 4, 7, 7, 9, 9]);
});

test('the count climbs and hits harder, and go lands on more', () => {
  const rounds = [3, 2, 1, 0].map((n) => heard('count', n));
  const tops = rounds.map((played) => Math.max(...played.map(({ midi }) => midi ?? 0)));
  const weights = rounds.map((played) => played.reduce((sum, { gain }) => sum + gain, 0));
  for (const list of [tops, weights]) list.forEach((x, i) => assert.ok(i === 0 || x > list[i - 1], `${list}`));
});

test('every item has its own sound, and use gets louder and brighter up close', () => {
  for (const method of ['item', 'useItem']) assert.equal(new Set(ITEMS.map((kind) => heard(method, kind, 1).map(({ name }) => name).join())).size, ITEMS.length);
  for (const kind of ITEMS) {
    const [far, middle, close] = [0, 0.5, 1].map((near) => heard('useItem', kind, near)[0]);
    assert.ok(far.gain < middle.gain && middle.gain < close.gain);
    assert.ok(far.filter < middle.filter && close.filter === undefined);
  }
});

test('the King is dull far off and huge up close, and nothing is as loud as his hand', () => {
  for (const method of ['windup', 'swing']) {
    const [far, middle, close] = [0, 0.5, 1].map((near) => heard(method, near)[0]);
    assert.ok(far.gain < middle.gain && middle.gain < close.gain, method);
    assert.ok(far.filter < middle.filter && close.filter === undefined, method);
    assert.equal(close.name, method);
  }
  // You fly toward him, so a forehand crosses from your right and a backhand from your left.
  const [fore, back] = [false, true].map((b) => heard('swing', 1, b)[0]);
  assert.ok(fore.pan > 0.5 && fore.panTo < -0.5 && back.pan < -0.5 && back.panTo > 0.5);
  const loudest = (method, ...args) => Math.max(...heard(method, ...args).map(({ gain }) => gain));
  for (const [method, ...args] of EFFECTS) if (!['slap', 'burst'].includes(method) && !(method === 'pad' && !['drum', 'toaster', 'strings'].includes(args[0]))) assert.ok(loudest('slap') > loudest(method, ...args), `${method} ${args} is louder`);
  assert.notDeepEqual(heard('dodge', 1).map(({ name }) => name), heard('nearMiss', 1).map(({ name }) => name));
});

test('what throws you in the house has a voice of its own, and the piano climbs in the key of the song', () => {
  const kinds = ['drum', 'toaster', 'strings', 'jet'].map((kind) => heard('pad', kind, 0).map(({ name }) => name).join());
  assert.equal(new Set(kinds).size, 4);
  assert.deepEqual(heard('pad', 'jet').map(({ name }) => name), heard('burst').map(({ name }) => name), 'other pads are a blast of air');
  const chords = [0, 1, 2, 3, 4].map((note) => heard('pad', 'strings', note).filter(({ midi }) => midi).map(({ midi }) => midi));
  chords.forEach((chord, i) => { assert.equal(chord.length, 5); for (const midi of chord) assert.ok(inKey(2, midi)); if (i) assert.ok(chord[0] > chords[i - 1][0]); });
  assert.notDeepEqual(heard('zip', 'left'), heard('fling', 'left'));
});

test('the candy kingdom has a song and an air of its own', () => {
  assert.ok(SOUNDS.placeCandy.loop > 8, 'a loop too short to go unnoticed');
  assert.equal(new Set(PLACES.map((mood) => TRACKS[mood].title)).size, PLACES.length, 'two places share a song');
});

test('being hit pushes the music down harder than anything else, and briefly', () => {
  const duck = (method, ...args) => {
    const { ducks, effects } = recorder();
    effects[method](...args);
    return ducks[0] ?? { depth: 0 };
  };
  const others = Math.max(...EFFECTS.filter(([name]) => name !== 'struck').map((call) => duck(...call).depth));
  const { depth, hold, recover } = duck('struck', 'bolt');
  assert.ok(depth > others && hold + recover < 1);
});

test('gaining a place steps up and losing one steps down', () => {
  for (const [better, direction] of [[true, 1], [false, -1]]) {
    const [first, second] = heard('place', better);
    assert.equal(Math.sign(second.midi - first.midi), direction);
    assert.ok(second.at > first.at);
  }
});

// A player the test drives by hand: `play` waits for `sound()`, or fails the way a browser does before the first click.
function jukebox() {
  const log = [];
  const param = () => ({ level: 0, setTargetAtTime(value) { this.level = value; } });
  class Deck {
    constructor() { this.fader = { gain: param() }; this.seconds = 0; this.playing = false; }
    onEnd(callback) { this.end = callback; }
    open(name) { this.name = name; this.seconds = 0; this.playing = false; }
    pause() { this.playing = false; }
    rewind() { this.seconds = 0; }
    play() { log.push(this.name); return new Promise((resolve, reject) => { this.sound = () => { this.playing = true; resolve(); }; this.refuse = () => reject(new Error('NotAllowedError')); }); }
  }
  const music = new Music({ context: { currentTime: 0 } }, { DeckType: Deck });
  const settle = () => new Promise((resolve) => { setImmediate(resolve); });
  const audible = () => music.decks.filter((deck) => deck.fader.gain.level > 0).map((deck) => deck.name);
  const start = async (name) => { music.play(name, { fade: 0.01 }); music.deck.sound(); await settle(); };
  return { music, log, settle, audible, start };
}

test('a song keeps playing until the next one really sounds', async () => {
  const { music, audible, settle, start } = jukebox();
  await start('menu');
  assert.deepEqual(audible(), ['menu']);
  music.play('dawn', { fade: 0.01 });
  await settle();
  assert.deepEqual(audible(), ['menu']);
  music.deck.sound();
  await settle();
  assert.deepEqual(audible(), ['dawn']);
});

test('asking for the song that is on does not start it over', async () => {
  const { music, log, start } = jukebox();
  await start('storm');
  music.play('storm');
  assert.deepEqual(log, ['storm']);
});

test('the ending of a race leads into the menu song, and a song of the course goes round again', async () => {
  const { music, log, start } = jukebox();
  await start('triumph');
  music.deck.end();
  assert.equal(log.at(-1), 'menu');
  await start('neon');
  music.deck.seconds = 200;
  music.deck.end();
  assert.deepEqual([music.name, music.deck.seconds, log.at(-1)], ['neon', 0, 'neon']);
});

test('a browser that refuses to play before a click starts on the click', async () => {
  const { music, audible, settle } = jukebox();
  music.play('menu', { fade: 0.01 });
  music.deck.refuse();
  await settle();
  assert.deepEqual(audible(), []);
  music.resume();
  music.deck.sound();
  await settle();
  assert.deepEqual(audible(), ['menu']);
});

test('a hidden tab plays nothing, and picks up the newest song when it returns', async () => {
  const { music, log, start } = jukebox();
  await start('menu');
  music.sleep();
  assert.ok(music.decks.every((deck) => !deck.playing));
  music.play('tide');
  assert.deepEqual(log, ['menu']);
  music.resume();
  assert.equal(log.at(-1), 'tide');
});
