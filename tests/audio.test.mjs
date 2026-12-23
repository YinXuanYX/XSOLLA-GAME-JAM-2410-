import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AudioEngine } from '../src/audio/AudioEngine.js';
import { Effects } from '../src/audio/effects.js';
import { MEDALS, arrange, energyFrom, fanfare, layerLevel, podium } from '../src/audio/arrangement.js';
import { RENDER_ORDER, renderSample } from '../src/audio/bank.js';
import { MOODS, chordAt, gateNote, moteNote } from '../src/audio/theory.js';

// Written out by hand from the design, not read from the code: C is 0.
const D_MAJOR = [2, 4, 6, 7, 9, 11, 1];
const D_MINOR = [2, 4, 5, 7, 9, 10, 0];
const E_MINOR = [4, 6, 7, 9, 11, 0, 2];
const G_MINOR = [7, 9, 10, 0, 2, 3, 5];
const A_LYDIAN = [9, 11, 1, 3, 4, 6, 8];
const F_DORIAN = [5, 7, 8, 10, 0, 2, 3];
const KEYS = { menu: D_MAJOR, dawn: D_MAJOR, storm: D_MINOR, night: D_MAJOR, neon: E_MINOR, ember: G_MINOR, tide: A_LYDIAN, cosmos: F_DORIAN };
const RACE_MOODS = ['neon', 'ember', 'tide', 'cosmos'];
const C_SHARP = 1;
const BARS = 16;
// Notes a chord borrows from outside the key, and the ones they push out: [in, out].
const BORROWED = { neon: { Aadd9: [1, 0] }, ember: { D: [6, 5], Abmaj7: [8, 9] } };

const inKey = (mood, midi, chord) => {
  const pc = midi % 12;
  // The storm borrows a C sharp over its A major chord and nowhere else.
  if (mood === 'storm' && chord?.symbol === 'A') return pc !== 0 && (pc === C_SHARP || KEYS.storm.includes(pc));
  const [borrowed, replaced] = BORROWED[mood]?.[chord?.symbol] ?? [];
  if (borrowed !== undefined) return pc !== replaced && (pc === borrowed || KEYS[mood].includes(pc));
  return KEYS[mood].includes(pc);
};

const everyChord = (visit) => {
  for (const mood of Object.keys(KEYS)) for (let bar = 0; bar < BARS; bar++) for (const step of [0, 8]) visit(mood, chordAt(mood, bar, step));
};

const CALLS = [
  ['setMood', 'dawn'], ['setMood', 'nowhere'], ['setVolumes', { master: 0.5, music: 0.2, sfx: 1 }], ['setVolumes', {}], ['setVolumes'],
  ['update', 1 / 60, { speed: 40, flow: 0.5, left: true, right: false, altitude: 50, state: 'running' }],
  ['update', NaN, { speed: NaN, state: 'nonsense' }], ['update', 0.016],
  ['hookFire', 'left'], ['hookHit', 'right', { sync: true }], ['hookHit', 'left'], ['hookRelease', 'left', 40],
  ['gate', 0, 10], ['mote', 3], ['burst'], ['nearMiss', 0.5], ['crash'], ['fall'], ['respawn'], ['finish', 'gold'],
  ['thunder', 0.5, 400], ['whale'], ['uiMove'], ['uiSelect'],
  ['setMood', 'neon'], ['setMood', 'ember'], ['setMood', 'tide'], ['setMood', 'cosmos'],
  ['count', 3], ['count', 0], ['launch'], ['tow'], ['slingshot'], ['relic'], ['drawTick', 0.5], ['item', 'gale'], ['useItem', 'bolt', 0.4],
  ['struck', 'bolt'], ['blocked'], ['place', true], ['place', false], ['lastCall'], ['podium', 1], ['podium'],
];

// Stands in for the browser's half of the engine and writes down what it is asked to play.
function recorder(mood, bar = 0, step = 0) {
  const played = [];
  const ducks = [];
  const mixer = {
    context: { currentTime: 10 },
    bank: { pitched: (inst, midi) => ({ inst, midi }) },
    play: (source, options = {}) => played.push({ ...(source.inst ? source : { inst: source, midi: null }), ...options }),
    duck: (depth, hold, recover) => ducks.push({ depth, hold, recover }),
  };
  return { played, ducks, mixer, effects: new Effects(mixer, { harmony: () => ({ mood, chord: chordAt(mood, bar, step) }) }, () => 0.5) };
}

const ITEMS = ['gale', 'bolt', 'pulse', 'ward'];
const RACE_CALLS = [
  ...[3, 2, 1, 0, NaN].map((n) => ['count', n]), ['launch'], ['tow'], ['slingshot'], ['relic'], ['blocked'], ['place', true], ['place', false], ['lastCall'],
  ...[0, 0.5, 1, 7, NaN].map((progress) => ['drawTick', progress]),
  ...[...ITEMS, 'unknown', undefined].flatMap((kind) => [['item', kind], ['struck', kind], ...[0, 0.5, 1, -3, undefined].map((near) => ['useItem', kind, near])]),
];

test('every method is a silent no-op without an AudioContext, before and after unlock', () => {
  assert.equal(globalThis.AudioContext, undefined);
  const engine = new AudioEngine();
  for (const pass of ['locked', 'unlocked']) {
    for (const [method, ...args] of CALLS) assert.doesNotThrow(() => engine[method](...args), `${method} while ${pass}`);
    engine.unlock();
    engine.unlock();
  }
});

test('gate bells stay in key and never step down', () => {
  everyChord((mood, chord) => {
    for (const total of [6, 12, 20]) {
      const notes = Array.from({ length: total }, (_, i) => gateNote(mood, chord, i, total));
      for (const midi of notes) assert.ok(inKey(mood, midi, chord), `${mood} ${chord.symbol} ${midi}`);
      notes.forEach((midi, i) => assert.ok(i === 0 || midi >= notes[i - 1]));
      assert.ok(notes.at(-1) >= notes[0] + 7, 'the last gate rings clearly higher than the first');
    }
  });
});

test('motes climb the scale and then stay near the top', () => {
  everyChord((mood, chord) => {
    const notes = Array.from({ length: 60 }, (_, i) => moteNote(mood, chord, i));
    for (const midi of notes) assert.ok(inKey(mood, midi, chord) && midi <= 98);
    for (let i = 1; i < 8; i++) assert.ok(notes[i] > notes[i - 1]);
    assert.ok(Math.min(...notes.slice(20)) >= notes[3]);
  });
});

test('odd gate and mote numbers still give a note', () => {
  const chord = chordAt('dawn', 0);
  for (let gate = 0; gate < 50; gate++) assert.ok(inKey('dawn', gateNote('dawn', chord, gate, 0), chord), 'an endless run has no total');
  for (const odd of [-1, NaN, undefined, 1e6, 2.5]) {
    assert.ok(inKey('dawn', gateNote('dawn', chord, odd, 10), chord));
    assert.ok(inKey('dawn', moteNote('dawn', chord, odd), chord));
  }
});

test('every note of the score is in key', () => {
  for (const mood of Object.keys(KEYS)) {
    let pitched = 0;
    for (const energy of [0, 0.5, 1]) {
      for (let step = 0; step < BARS * 16 * 2; step++) {
        const chord = chordAt(mood, Math.floor(step / 16), step % 16);
        for (const note of arrange(mood, step, energy, () => 0.1)) {
          if (note.midi === null) continue;
          pitched++;
          assert.ok(inKey(mood, note.midi, chord), `${mood} step ${step} ${note.inst} ${note.midi} over ${chord.symbol}`);
          assert.ok(note.vel > 0 && note.vel <= 1 && note.beats > 0);
        }
      }
    }
    assert.ok(pitched > 200);
  }
});

test('the same theme opens every mood', () => {
  const contour = (mood) => {
    const tune = [];
    const layer = mood === 'menu' ? 'hint' : 'lead';
    for (let step = 0; step < 32; step++) {
      const note = arrange(mood, step, 1, () => 0.9).find((n) => n.layer === layer);
      if (note) tune.push([step, note.midi]);
    }
    return tune.map(([step, midi], i) => [step, i ? Math.sign(midi - tune[i - 1][1]) : 0]);
  };
  const theme = [[0, 0], [4, 1], [10, 1], [16, 1], [28, -1]];
  for (const mood of Object.keys(KEYS)) assert.deepEqual(contour(mood), theme, mood);
});

test('layers arrive in order as speed and flow build', () => {
  const heard = (speed, flow) => ['pad', 'pulse', 'arp', 'perc', 'drums', 'lead'].filter((layer) => layerLevel('dawn', layer, energyFrom(speed, flow)) > 0.05);
  assert.deepEqual(heard(0, 0), ['pad']);
  assert.deepEqual(heard(45, 0.1), ['pad', 'pulse', 'arp']);
  assert.deepEqual(heard(50, 0.3), ['pad', 'pulse', 'arp', 'perc']);
  assert.deepEqual(heard(75, 0.9), ['pad', 'pulse', 'arp', 'perc', 'drums', 'lead']);
});

test('race moods keep finding new things to play for a whole race', () => {
  for (const mood of RACE_MOODS) {
    const { bars, bpm } = MOODS[mood];
    assert.ok(bars.length >= 8 && new Set(bars.flat().map(({ symbol }) => symbol)).size >= 6);
    const phrases = Math.floor(180 / (240 / bpm) / 4);
    const heard = Array.from({ length: phrases }, (_, phrase) =>
      JSON.stringify(Array.from({ length: 64 }, (_, i) => arrange(mood, phrase * 64 + i, 1, () => 0.5))));
    assert.ok(new Set(heard).size >= 12, `${mood} has ${new Set(heard).size} different phrases`);
  }
});

test('the ember tune only grows its second voices flat out', () => {
  const voices = (energy) => arrange('ember', 0, energy, () => 0.5).filter(({ layer }) => layer === 'lead').length;
  assert.ok(voices(1) > voices(0.7));
});

test('race moods fit the voices the mixer has', () => {
  for (const mood of ['dawn', 'storm', ...RACE_MOODS]) {
    const beat = 60 / MOODS[mood].bpm;
    const starts = Array(16 * 48).fill(0);
    for (let step = 0; step < starts.length; step++) starts[step] = arrange(mood, step, 1, () => 0.5).length;
    for (let bar = 0; bar < 48; bar++) {
      const second = starts.slice(bar * 16, bar * 16 + 16).reduce((sum, n) => sum + n, 0) / (beat * 4);
      assert.ok(second < 60, `${mood} bar ${bar} starts ${second} notes a second`);
    }
  }
});

test('race sounds stay in key, finite and few, whatever they are given', () => {
  for (const mood of Object.keys(KEYS)) for (let bar = 0; bar < BARS; bar++) for (const step of [0, 8]) {
    const chord = chordAt(mood, bar, step);
    for (const [method, ...args] of RACE_CALLS) {
      const { played, effects } = recorder(mood, bar, step);
      effects[method](...args);
      const name = `${mood} ${chord.symbol} ${method} ${args}`;
      assert.ok(played.length > 0 && played.length <= (method === 'drawTick' ? 2 : 7), `${name} uses ${played.length} voices`);
      for (const { midi, gain, inst, at = 10, rate = 1, filter = 1000, verb = 0 } of played) {
        assert.ok([gain, at, rate, filter, verb].every(Number.isFinite) && gain > 0 && gain <= 1 && at >= 10 && at < 12, `${name} ${inst}`);
        if (midi !== null) assert.ok(inKey(mood, midi, chord), `${name} ${inst} ${midi}`);
      }
    }
  }
});

test('the count climbs, even over a chord change, and go lands on more', () => {
  for (const mood of Object.keys(KEYS)) for (let bar = 0; bar < BARS; bar++) {
    const { played, effects } = recorder(mood, bar);
    const tops = [];
    const weights = [];
    for (const [i, n] of [3, 2, 1].entries()) {
      effects.score.harmony = () => ({ mood, chord: chordAt(mood, bar + i) });
      played.length = 0;
      effects.count(n);
      tops.push(Math.max(...played.map(({ midi }) => midi ?? 0)));
      weights.push(played.reduce((sum, { gain }) => sum + gain, 0));
    }
    played.length = 0;
    effects.count(0);
    weights.push(played.reduce((sum, { gain }) => sum + gain, 0));
    for (const list of [tops, weights]) list.forEach((x, i) => assert.ok(i === 0 || x > list[i - 1], `${mood} ${bar} ${list}`));
  }
});

test('every item has its own sound, and use gets louder and brighter up close', () => {
  const signature = (method, ...args) => {
    const { played, effects } = recorder('dawn');
    effects[method](...args);
    return played;
  };
  for (const method of ['item', 'useItem']) {
    assert.equal(new Set(ITEMS.map((kind) => JSON.stringify(signature(method, kind, 1)))).size, ITEMS.length);
  }
  for (const kind of ITEMS) {
    const [far, middle, close] = [0, 0.5, 1].map((near) => signature('useItem', kind, near)[0]);
    assert.ok(far.gain < middle.gain && middle.gain < close.gain);
    assert.ok(far.filter < middle.filter && close.filter === undefined);
  }
});

test('being hit pushes the music down harder than anything else, and briefly', () => {
  const duck = (method, ...args) => {
    const { ducks, effects } = recorder('storm');
    effects[method](...args);
    return ducks[0]?.depth ?? 0;
  };
  for (const kind of ['bolt', 'pulse']) {
    for (const [method, ...args] of [...RACE_CALLS.filter(([name]) => name !== 'struck'), ['burst'], ['crash'], ['gate', 0, 9]]) assert.ok(duck('struck', kind) > duck(method, ...args), method);
    const { ducks, effects } = recorder('storm');
    effects.struck(kind);
    assert.ok(ducks[0].hold + ducks[0].recover < 1);
  }
});

test('gaining a place steps up and losing one steps down', () => {
  everyChord((mood, chord) => {
    for (const [better, direction] of [[true, 1], [false, -1]]) {
      const { played, effects } = recorder(mood);
      effects.score.harmony = () => ({ mood, chord });
      effects.place(better);
      const [first, second] = played.filter(({ inst }) => inst === 'marimba');
      assert.equal(Math.sign(second.midi - first.midi), direction);
      assert.ok(second.at > first.at);
    }
  });
});

test('the podium is grandest for first, and always in D major', () => {
  const sizes = [1, 2, 3, 4].map((place) => podium(place).length);
  sizes.forEach((size, i) => assert.ok(i === 0 || size < sizes[i - 1]));
  assert.ok(podium(1).length > fanfare('gold').length);
  for (const odd of [8, 0, NaN, undefined]) assert.deepEqual(podium(odd), podium(4));
  for (const place of [1, 2, 3, 4]) for (const { midi, vel, at, length } of podium(place)) {
    assert.ok(vel > 0 && vel <= 1 && at >= 0 && at < 4 && length > 0);
    if (midi !== null) assert.ok(D_MAJOR.includes(midi % 12));
  }
});

test('better medals get a richer fanfare, always ending in D major', () => {
  const sizes = MEDALS.map((medal) => fanfare(medal).length);
  assert.deepEqual(MEDALS, ['none', 'bronze', 'silver', 'gold', 'author']);
  sizes.forEach((size, i) => assert.ok(i === 0 || size > sizes[i - 1]));
  for (const medal of [...MEDALS, 'unknown']) for (const { midi } of fanfare(medal)) if (midi !== null) assert.ok(D_MAJOR.includes(midi % 12));
});

test('every rendered sound is finite, unclipped, centred and starts and ends without a click', () => {
  for (const name of RENDER_ORDER) {
    const { channels, loop } = renderSample(name);
    for (const data of channels) {
      let peak = 0;
      let sum = 0;
      for (const x of data) {
        peak = Math.max(peak, Math.abs(x));
        sum += x;
      }
      assert.ok(Number.isFinite(sum) && peak > 0.05, `${name} is silent or broken`);
      if (name !== 'impulse') assert.ok(peak <= 1.1, `${name} peaks at ${peak}`);
      assert.ok(Math.abs(sum / data.length) < 0.003, `${name} has an offset`);
      const seam = loop ? Math.abs(data[0] - data.at(-1)) : Math.max(Math.abs(data[0]), Math.abs(data.at(-1)));
      assert.ok(seam < (name === 'wind' ? 0.45 : 0.12), `${name} seam ${seam}`);
    }
  }
});
