const PITCH = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

const QUALITY = {
  '': [0, 4, 7],
  add9: [0, 4, 7, 14],
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 14],
  'maj7#11': [0, 4, 7, 11, 18],
  7: [0, 4, 7, 10],
  m: [0, 3, 7],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 7, 10, 14],
  m7b5: [0, 3, 6, 10],
  sus4: [0, 5, 7],
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const DORIAN = [0, 2, 3, 5, 7, 9, 10];

export const STEPS_PER_BAR = 16;

export function parseChord(symbol) {
  const [, root, quality] = /^([A-G][#b]?)(.*)$/.exec(symbol);
  const pc = PITCH[root];
  return { symbol, root: pc, tones: QUALITY[quality].map((i) => (pc + i) % 12) };
}

// The Aero-Hook theme: leap, step, leap, sigh. Scale degrees from the tonic, so each mood
// recolours the same tune. [bar, beat, degree, beats]
const tune = (notes) => notes.map(([bar, beat, degree, beats]) => ({ bar, beat, degree, beats }));

export const MOTIF = tune([
  [0, 0, -3, 1], [0, 1, 0, 1.5], [0, 2.5, 1, 1.5],
  [1, 0, 4, 3], [1, 3, 2, 1],
  [2, 0, 3, 1.5], [2, 1.5, 2, 1], [2, 2.5, 0, 1.5],
  [3, 0, 1, 3.5],
  [4, 0, -2, 1], [4, 1, 1, 1.5], [4, 2.5, 2, 1.5],
  [5, 0, 5, 3], [5, 3, 4, 1],
  [6, 0, 7, 2], [6, 2, 5, 1], [6, 3, 4, 1],
  [7, 0, 4, 3.5],
]);

// Each entry of `bars` is one bar. Two symbols split the bar in half.
// The race moods run twice as long, with an answer to the theme over the second half.
const mood = (bpm, tonic, scale, bars, answer = []) => ({
  bpm,
  tonic,
  scale,
  bars: bars.map((bar) => bar.split(' ').map(parseChord)),
  tune: [...MOTIF, ...tune(answer)],
});

export const MOODS = {
  menu: mood(66, 62, MAJOR, ['Dadd9', 'Gmaj9', 'Em9', 'Asus4 A', 'Em9', 'Bm7', 'Gmaj7', 'Asus4']),
  dawn: mood(118, 62, MAJOR, ['Dadd9', 'Bm7', 'Gmaj9', 'Asus4 A', 'Em9', 'Bm7', 'Gmaj7', 'Asus4 A']),
  storm: mood(126, 62, MINOR, ['Dm', 'Bbmaj7', 'Gm9', 'Asus4 A', 'Em7b5', 'Bbmaj7', 'Gm7', 'Asus4 A']),
  night: mood(92, 59, MINOR, ['Bm9', 'Gmaj7', 'Em9', 'F#m7', 'Gmaj7#11', 'Em9', 'Gmaj7', 'F#m7']),
  neon: mood(128, 64, MINOR, [
    'Em9', 'Cmaj7', 'Am9', 'Dadd9', 'Cmaj7#11', 'Am9', 'Cmaj7', 'Bm7',
    'Gadd9', 'Dadd9', 'Aadd9', 'Cmaj7', 'Gadd9', 'Dadd9', 'Am9', 'Bm7',
  ], [
    [8, 0, 4, 1], [8, 1, 2, 1.5], [8, 2.5, 3, 1.5],
    [9, 0, 1, 3], [9, 3, 0, 1],
    [10, 0, 3, 1], [10, 1, 4, 1.5], [10, 2.5, 5, 1.5],
    [11, 0, 4, 3], [11, 3, 2, 1],
    [12, 0, 6, 1], [12, 1, 4, 1.5], [12, 2.5, 3, 1.5],
    [13, 0, 8, 3], [13, 3, 7, 1],
    [14, 0, 7, 2], [14, 2, 5, 1], [14, 3, 4, 1],
    [15, 0, 8, 3.5],
  ]),
  ember: mood(132, 67, MINOR, [
    'Gm', 'Bbadd9', 'Cm7', 'F', 'Ebmaj7#11', 'Cm9', 'Ebmaj7', 'Dsus4 D',
    'Gm', 'Abmaj7', 'Gm', 'Abmaj7', 'Ebmaj7', 'F', 'Cm7', 'Dsus4 D',
  ], [
    [8, 0, 0, 1], [8, 1, 0, 1.5], [8, 2.5, 2, 1.5],
    [9, 0, 1, 3], [9, 3, 0, 1],
    [10, 0, 2, 1], [10, 1, 2, 1.5], [10, 2.5, 4, 1.5],
    [11, 0, 5, 3], [11, 3, 3, 1],
    [12, 0, 4, 1], [12, 1, 5, 1.5], [12, 2.5, 7, 1.5],
    [13, 0, 8, 3], [13, 3, 6, 1],
    [14, 0, 9, 2], [14, 2, 7, 1], [14, 3, 5, 1],
    [15, 0, 8, 2], [15, 2, 6, 1.5],
  ]),
  tide: mood(116, 69, LYDIAN, [
    'Aadd9', 'C#m7', 'B7', 'Eadd9', 'Badd9', 'F#m7', 'Amaj7', 'Esus4 E',
    'F#m9', 'Amaj7', 'C#m7', 'Badd9', 'F#m9', 'Amaj7', 'C#m7 B', 'Esus4 E',
  ], [
    [8, 0, 5, 1], [8, 1, 4, 1.5], [8, 2.5, 2, 1.5],
    [9, 0, 4, 3], [9, 3, 2, 1],
    [10, 0, 6, 1], [10, 1, 4, 1.5], [10, 2.5, 8, 1.5],
    [11, 0, 5, 3], [11, 3, 3, 1],
    [12, 0, 5, 1], [12, 1, 6, 1.5], [12, 2.5, 7, 1.5],
    [13, 0, 9, 3], [13, 3, 7, 1],
    [14, 0, 8, 2], [14, 2, 5, 1], [14, 3, 3, 1],
    [15, 0, 4, 3.5],
  ]),
  cosmos: mood(124, 65, DORIAN, [
    'Fm9', 'Abmaj7', 'Bbadd9', 'Ebadd9', 'Gm7', 'Bbadd9', 'Abmaj7#11', 'Cm7',
    'Ebadd9', 'Bbadd9', 'Fm9', 'Abmaj9', 'Ebadd9', 'Bbadd9', 'Gm7', 'Cm7',
  ], [
    [8, 0, 6, 1], [8, 1, 3, 1.5], [8, 2.5, 6, 1.5],
    [9, 0, 7, 3], [9, 3, 5, 1],
    [10, 0, 7, 1], [10, 1, 6, 1.5], [10, 2.5, 4, 1.5],
    [11, 0, 8, 3], [11, 3, 6, 1],
    [12, 0, 8, 1], [12, 1, 6, 1.5], [12, 2.5, 3, 1.5],
    [13, 0, 7, 3], [13, 3, 8, 1],
    [14, 0, 10, 2], [14, 2, 8, 1], [14, 3, 7, 1],
    [15, 0, 8, 3.5],
  ]),
};

export const midiToHz = (midi) => 440 * 2 ** ((midi - 69) / 12);
export const pitchClass = (midi) => ((midi % 12) + 12) % 12;

const semitonesApart = (a, b) => {
  const d = pitchClass(a - b);
  return Math.min(d, 12 - d);
};

export function chordAt(moodName, bar, step = 0) {
  const { bars } = MOODS[moodName];
  const chords = bars[((bar % bars.length) + bars.length) % bars.length];
  return chords[chords.length > 1 && step >= STEPS_PER_BAR / 2 ? 1 : 0];
}

// The key's scale, bent where the chord leaves it (the raised seventh over A major in the storm).
// The tonic never bends, and every note keeps its place, so a degree finds its bent note.
export function chordScale(moodName, chord) {
  const { tonic, scale } = MOODS[moodName];
  const pcs = scale.map((i) => pitchClass(tonic + i));
  for (const tone of chord.tones) {
    if (pcs.includes(tone)) continue;
    const bent = pcs.findIndex((pc, i) => i > 0 && semitonesApart(pc, tone) === 1 && !chord.tones.includes(pc));
    if (bent >= 0) pcs[bent] = tone;
  }
  return pcs;
}

export function degreeToMidi(moodName, degree, chord = MOODS[moodName].bars[0][0]) {
  const { tonic, scale } = MOODS[moodName];
  const octave = Math.floor(degree / 7);
  const step = degree - octave * 7;
  const midi = tonic + octave * 12 + scale[step];
  return midi + pitchClass(chordScale(moodName, chord)[step] - midi + 6) - 6;
}

// Every note between low and high that rings with the chord: its tones, plus scale notes
// that do not rub a semitone against one.
export function ladder(moodName, chord, low, high) {
  const pcs = chordScale(moodName, chord);
  const notes = [];
  for (let midi = low; midi <= high; midi++) {
    const pc = pitchClass(midi);
    if (!pcs.includes(pc)) continue;
    if (chord.tones.includes(pc) || chord.tones.every((tone) => semitonesApart(pc, tone) > 1)) notes.push(midi);
  }
  return notes;
}

export function chordTones(chord, low, high) {
  const notes = [];
  for (let midi = low; midi <= high; midi++) if (chord.tones.includes(pitchClass(midi))) notes.push(midi);
  return notes;
}

export function gateNote(moodName, chord, index, total) {
  const steps = ladder(moodName, chord, 57, 88);
  const i = Math.max(0, Math.floor(index) || 0);
  if (!(total > 0) || !Number.isFinite(total)) return steps[i % steps.length];
  const position = total > steps.length ? Math.floor((i * steps.length) / total) : i;
  return steps[Math.min(position, steps.length - 1)];
}

export function moteNote(moodName, chord, chain) {
  const steps = ladder(moodName, chord, 74, 98);
  const i = Math.max(0, Math.floor(chain) || 0);
  if (i < steps.length) return steps[i];
  return steps[steps.length - 5 + ((i - steps.length) % 5)];
}

export function bassNote(chord, low = 31) {
  return low + pitchClass(chord.root - low);
}

// Moves each voice to the nearest free tone of the next chord, so pads glide instead of jump.
export function voiceLead(previous, chord, low, high) {
  const pool = chordTones(chord, low, high);
  const centre = (low + high) / 2;
  const taken = new Set();
  for (const pc of new Set(chord.tones)) {
    const options = pool.filter((midi) => pitchClass(midi) === pc);
    const cost = (midi) =>
      previous.length ? Math.min(...previous.map((p) => Math.abs(p - midi))) + Math.abs(midi - centre) * 0.1 : Math.abs(midi - centre);
    taken.add(options.reduce((best, midi) => (cost(midi) < cost(best) ? midi : best)));
  }
  return [...taken].sort((a, b) => a - b);
}
