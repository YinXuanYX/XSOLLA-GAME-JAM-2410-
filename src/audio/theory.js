const PITCH = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, Ab: 8, A: 9, Bb: 10, B: 11 };

const QUALITY = {
  '': [0, 4, 7],
  add9: [0, 4, 7, 14],
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 14],
  'maj7#11': [0, 4, 7, 11, 18],
  m: [0, 3, 7],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 7, 10, 14],
  m7b5: [0, 3, 6, 10],
  sus4: [0, 5, 7],
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

export const STEPS_PER_BAR = 16;

export function parseChord(symbol) {
  const [, root, quality] = /^([A-G][#b]?)(.*)$/.exec(symbol);
  const pc = PITCH[root];
  return { symbol, root: pc, tones: QUALITY[quality].map((i) => (pc + i) % 12) };
}

// Each entry is one bar. Two symbols split the bar in half.
const mood = (bpm, tonic, scale, bars) => ({
  bpm,
  tonic,
  scale,
  bars: bars.map((bar) => bar.split(' ').map(parseChord)),
});

export const MOODS = {
  menu: mood(66, 62, MAJOR, ['Dadd9', 'Gmaj9', 'Em9', 'Asus4 A', 'Em9', 'Bm7', 'Gmaj7', 'Asus4']),
  dawn: mood(118, 62, MAJOR, ['Dadd9', 'Bm7', 'Gmaj9', 'Asus4 A', 'Em9', 'Bm7', 'Gmaj7', 'Asus4 A']),
  storm: mood(126, 62, MINOR, ['Dm', 'Bbmaj7', 'Gm9', 'Asus4 A', 'Em7b5', 'Bbmaj7', 'Gm7', 'Asus4 A']),
  night: mood(92, 59, MINOR, ['Bm9', 'Gmaj7', 'Em9', 'F#m7', 'Gmaj7#11', 'Em9', 'Gmaj7', 'F#m7']),
};

// The Aero-Hook theme: leap, step, leap, sigh. Scale degrees from the tonic, so each mood
// recolours the same tune. [bar, beat, degree, beats]
export const MOTIF = [
  [0, 0, -3, 1], [0, 1, 0, 1.5], [0, 2.5, 1, 1.5],
  [1, 0, 4, 3], [1, 3, 2, 1],
  [2, 0, 3, 1.5], [2, 1.5, 2, 1], [2, 2.5, 0, 1.5],
  [3, 0, 1, 3.5],
  [4, 0, -2, 1], [4, 1, 1, 1.5], [4, 2.5, 2, 1.5],
  [5, 0, 5, 3], [5, 3, 4, 1],
  [6, 0, 7, 2], [6, 2, 5, 1], [6, 3, 4, 1],
  [7, 0, 4, 3.5],
].map(([bar, beat, degree, beats]) => ({ bar, beat, degree, beats }));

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
export function chordScale(moodName, chord) {
  const { tonic, scale } = MOODS[moodName];
  const pcs = scale.map((i) => pitchClass(tonic + i));
  for (const tone of chord.tones) {
    if (pcs.includes(tone)) continue;
    const bent = pcs.findIndex((pc) => semitonesApart(pc, tone) === 1 && !chord.tones.includes(pc));
    if (bent >= 0) pcs[bent] = tone;
  }
  return pcs;
}

export function degreeToMidi(moodName, degree, chord = MOODS[moodName].bars[0][0]) {
  const { tonic, scale } = MOODS[moodName];
  const octave = Math.floor(degree / 7);
  const midi = tonic + octave * 12 + scale[degree - octave * 7];
  const pcs = chordScale(moodName, chord);
  if (pcs.includes(pitchClass(midi))) return midi;
  return pcs.includes(pitchClass(midi + 1)) ? midi + 1 : midi - 1;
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
