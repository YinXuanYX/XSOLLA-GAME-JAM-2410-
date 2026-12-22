import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AudioEngine } from '../src/audio/AudioEngine.js';
import { MEDALS, arrange, energyFrom, fanfare, layerLevel } from '../src/audio/arrangement.js';
import { RENDER_ORDER, renderSample } from '../src/audio/bank.js';
import { chordAt, gateNote, moteNote } from '../src/audio/theory.js';

// Written out by hand from the design, not read from the code: C is 0.
const D_MAJOR = [2, 4, 6, 7, 9, 11, 1];
const D_MINOR = [2, 4, 5, 7, 9, 10, 0];
const KEYS = { menu: D_MAJOR, dawn: D_MAJOR, storm: D_MINOR, night: D_MAJOR };
const C_SHARP = 1;
const BARS = 8;

const inKey = (mood, midi, chord) => {
  const pc = midi % 12;
  // The storm borrows a C sharp over its A major chord and nowhere else.
  if (mood === 'storm' && chord?.symbol === 'A') return pc !== 0 && (pc === C_SHARP || KEYS.storm.includes(pc));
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
