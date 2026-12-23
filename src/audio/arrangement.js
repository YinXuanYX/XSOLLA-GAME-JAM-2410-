import {
  MOODS, STEPS_PER_BAR, bassNote, chordAt, chordTones, degreeToMidi, ladder, pitchClass, voiceLead,
} from './theory.js';

// Energy at which each layer starts to appear and is fully in.
const LAYERS = {
  pad: [-1, 0],
  bass: [0.1, 0.24],
  pulse: [0.16, 0.32],
  arp: [0.24, 0.42],
  perc: [0.42, 0.58],
  drums: [0.62, 0.78],
  lead: [0.66, 0.84],
};

export const LAYER_NAMES = [...Object.keys(LAYERS), 'hint'];

const smooth = (x) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

export function layerLevel(moodName, layer, energy) {
  if (moodName === 'menu') return 1;
  // The bell statement of the theme hands over to the lead.
  if (layer === 'hint') return 1 - smooth((energy - 0.5) / 0.2);
  const [from, to] = LAYERS[layer];
  const level = smooth((energy - from) / (to - from));
  // Pads step back as the band comes in. Everyone else leans in with the flight.
  return level * (layer === 'pad' ? 1 - 0.3 * smooth((energy - 0.6) / 0.3) : 0.7 + 0.3 * energy);
}

export function energyFrom(speed, flow) {
  const s = Math.min(1, Math.max(0, (speed - 10) / 58));
  return Math.min(1, 0.62 * s + 0.48 * Math.min(1, Math.max(0, flow)));
}

const VOICINGS = Object.fromEntries(
  Object.entries(MOODS).map(([name, { bars }]) => {
    let previous = [];
    return [name, bars.map((chords) => chords.map((chord) => (previous = voiceLead(previous, chord, 52, 77))))];
  }),
);

// One digit per sixteenth, 0 silent to 9 full.
const hit = (pattern, step) => Number(pattern[step]) / 9;

const ROLL = [0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 3, 4, 2, 3, 1];
const spread = (i, n, width) => (n > 1 ? ((i / (n - 1)) * 2 - 1) * width : 0);
const pick = (notes, i) => notes[Math.min(notes.length - 1, i)];
const fifth = (chord, root) => root + pitchClass(chord.tones[2] - chord.root);
// A second player under the tune, on the first chord tone at least a third below it.
const under = (chord, midi) => chordTones(chord, midi - 9, midi - 3).at(-1);

const PARTS = {
  menu({ bar, step, cycle, chord, chordStart, chordBeats, voicing, theme, note, rand }) {
    if (chordStart) {
      voicing.forEach((midi, i) => {
        note('pad', 'choir', midi, 0.56, chordBeats + 0.4, { pan: spread(i, voicing.length, 0.7) });
        note('pad', 'strings', midi - 12, 0.34, chordBeats + 0.4, { pan: -spread(i, voicing.length, 0.5) });
      });
      note('bass', 'sub', bassNote(chord), 0.6, chordBeats * 0.95);
      const roll = chordTones(chord, 57, 84);
      if (bar % 2 === 1) roll.forEach((midi, i) => note('arp', 'harp', midi, 0.7 - i * 0.03, 4, { late: i * 0.085, pan: spread(i, roll.length, 0.6) }));
    }
    // One phrase per cycle leaves room to breathe.
    if (theme && (cycle % 2 === 0) === bar < 4) {
      note('hint', 'harp', theme.midi, 1, theme.beats + 1.5, { pan: -0.12 });
      note('hint', 'glass', theme.midi + 12, 0.46, 4, { pan: 0.2 });
    }
    if (step % 4 === 2 && rand() < 0.16) {
      const high = ladder('menu', chord, 86, 98);
      note('arp', 'glass', high[Math.floor(rand() * high.length)], 0.26, 4, { pan: rand() * 1.4 - 0.7 });
    }
  },

  dawn({ bar, step, cycle, chord, chordStart, chordBeats, voicing, theme, note, energy, rand }) {
    if (chordStart) {
      voicing.forEach((midi, i) => {
        note('pad', 'choir', midi, 0.75, chordBeats + 0.5, { pan: spread(i, voicing.length, 0.7) });
        note('perc', 'strings', midi + 12, 0.3, chordBeats + 0.3, { pan: -spread(i, voicing.length, 0.8) });
      });
      if (bar % 4 === 0) note('drums', 'cymbal', null, bar ? 0.4 : 0.6, 4, { pan: 0.25 });
    }
    const root = bassNote(chord);
    if (energy < 0.5) {
      if (chordStart) note('bass', 'sub', root, 0.75, chordBeats * 0.92);
    } else {
      const v = hit('9006006080060060', step);
      if (v) note('bass', 'bass', step === 14 ? root + 12 : root, v, 0.6);
    }
    const p = hit('9004006080050070', step);
    if (p) note('pulse', 'pizz', pick(chordTones(chord, 45, 64), [0, 2, 1, 0, 2, 1][Math.floor(step / 3)]), p * 0.9, 1, { pan: -0.3 });
    if (step % 2 === 0 || energy > 0.46) {
      const tones = chordTones(chord, 62, 88);
      const i = ROLL[(step + (bar % 2) * 5) % 16];
      note('arp', 'harp', pick(tones, i), (step % 3 === 0 ? 0.62 : 0.4) + rand() * 0.08, 1.6, { pan: spread(i, 7, 0.55) });
    }
    note('perc', 'shaker', null, hit('5273527352735274', step), 0.5, { pan: 0.4 });
    note('perc', 'frame', null, hit('9002050070040500', step), 1, { pan: -0.15 });
    note('drums', 'kick', null, hit('9000006080000050', step), 1);
    note('drums', 'snare', null, hit(bar === 7 ? '0000900000909579' : '0000900000009002', step), 1, { pan: 0.06 });
    note('drums', 'hat', null, hit('0060006000600062', step), 0.5, { pan: -0.35 });
    if (theme) {
      note('lead', 'horn', theme.midi, 0.85, theme.beats * 0.96, { pan: -0.1 });
      note('lead', 'flute', theme.midi + 12, 0.6, theme.beats * 0.96, { pan: 0.18 });
      if (cycle % 2 === 0) note('hint', 'glass', theme.midi + 12, 0.55, 3, { pan: 0.2 });
    }
  },

  storm({ bar, step, cycle, chord, chordStart, chordBeats, voicing, theme, note, energy }) {
    if (chordStart) {
      voicing.forEach((midi, i) => {
        note('pad', 'strings', midi - 12, 0.7, chordBeats + 0.5, { pan: spread(i, voicing.length, 0.7) });
        note('pad', 'choir', midi, 0.38, chordBeats + 0.5, { pan: -spread(i, voicing.length, 0.8) });
      });
      note('bass', 'sub', bassNote(chord), energy > 0.5 ? 0.42 : 0.7, chordBeats * 0.95);
    }
    const root = bassNote(chord);
    if (energy > 0.5) {
      const v = hit('9000700080007000', step);
      if (v) note('bass', 'bass', root, v, 0.8);
    }
    const gallop = hit('9056805690568057', step);
    if (gallop) {
      const tones = chordTones(chord, 38, 60);
      const i = [0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0, 2, 0, 1, 1][step];
      note('pulse', 'spiccato', pick(tones, i), gallop, 0.35, { pan: -0.35 + (step % 2) * 0.2 });
      note('pulse', 'spiccato', pick(tones, i) + 12, gallop * 0.55, 0.3, { pan: 0.35 });
    }
    if (step % 2 === 0) {
      const tones = chordTones(chord, 57, 81);
      const i = [5, 3, 4, 2, 3, 1, 2, 0][step / 2];
      note('arp', 'harp', pick(tones, i), step % 8 === 0 ? 0.75 : 0.54, 1.4, { pan: spread(i, 6, 0.6) });
    }
    const odd = bar % 2 === 1;
    note('perc', 'taiko', null, hit(odd ? '9000006080050070' : '9004006070040060', step), 1, { pan: -0.12 });
    note('perc', 'rim', null, hit('0050050400500505', step), 0.5, { pan: 0.45 });
    note('drums', 'taikoMid', null, hit(bar === 7 ? '0060700034567899' : '0060700300607054', step), 1, { pan: 0.28 });
    note('drums', 'slap', null, hit('0000800000008003', step), 1, { pan: -0.2 });
    if (step === 0 && bar % 4 === 0) note('drums', 'boom', null, 0.85, 4);
    if (step === 0 && bar % 4 === 0) note('drums', 'cymbal', null, 0.55, 4, { pan: -0.3 });
    if (theme) {
      note('lead', 'horn', theme.midi - 12, 0.95, theme.beats * 0.96, { pan: 0.1 });
      note('lead', 'horn', theme.midi, 0.85, theme.beats * 0.96, { pan: -0.25 });
      if (cycle % 2 === 0) note('hint', 'glass', theme.midi, 0.5, 3, { pan: -0.2 });
    }
  },

  night({ bar, step, cycle, chord, chordStart, chordBeats, voicing, theme, note, energy, rand }) {
    if (chordStart) {
      voicing.forEach((midi, i) => {
        note('pad', 'aurora', midi + 12, 0.55, chordBeats + 0.8, { pan: spread(i, voicing.length, 0.9) });
        note('pad', 'choir', midi, 0.42, chordBeats + 0.8, { pan: -spread(i, voicing.length, 0.6) });
      });
      note('bass', 'sub', bassNote(chord), 0.9, chordBeats * 0.96);
    }
    const p = hit('7000500600500040', step);
    if (p) note('pulse', 'pizz', pick(chordTones(chord, 54, 71), step === 0 ? 0 : 1 + (step % 3)), p * 0.85, 1, { pan: 0.25 });
    if (hit(energy > 0.6 ? '9030605030603050' : '9000600500600030', step)) {
      const tones = ladder('night', chord, 71, 92);
      const i = (ROLL[step] + bar * 2) % Math.min(8, tones.length);
      note('arp', 'glass', tones[i], 0.36 + rand() * 0.14, 3, { pan: spread(i, 8, 0.75) });
    }
    note('perc', 'kick', null, hit('7000000000400000', step) * 0.7, 1);
    note('perc', 'rim', null, hit('0002000400000300', step), 0.5, { pan: 0.55 });
    note('perc', 'shaker', null, hit('3020403030204030', step), 0.5, { pan: -0.45 });
    note('drums', 'boom', null, hit(bar % 2 ? '0000000000000000' : '7000000000000000', step), 4);
    note('drums', 'kick', null, hit('8000000400600000', step), 1);
    note('drums', 'snare', null, hit(bar === 7 ? '0000000090040657' : '0000000090000000', step), 1, { pan: 0.05 });
    note('drums', 'hat', null, hit('0040004000400043', step), 0.5, { pan: 0.35 });
    if (theme) {
      note('lead', 'flute', theme.midi + 12, 1, theme.beats * 0.98, { pan: -0.12 });
      note('lead', 'glass', theme.midi + 24, 0.42, 3, { pan: 0.3 });
      if (cycle % 2 === 0) note('hint', 'glass', theme.midi + 12, 0.6, 4, { pan: 0.15 });
    }
  },

  // The race moods change players on every pass of their 16 bars and come round after three.
  // The middle pass drops the band for four bars and builds it back.
  neon({ bar, step, cycle, chord, chordStart, chordBeats, voicing, theme, note, energy, rand }) {
    const pass = cycle % 3;
    const drop = pass === 1 && bar >= 8 && bar < 12;
    const root = bassNote(chord);
    if (chordStart) {
      voicing.forEach((midi, i) => {
        note('pad', 'aurora', midi + 12, 0.56, chordBeats + 0.6, { pan: spread(i, voicing.length, 0.9) });
        note('pad', 'saw', midi, 0.42, chordBeats + 0.1, { pan: -spread(i, voicing.length, 0.7) });
      });
      if (energy < 0.5 || drop) note('bass', 'sub', root, 0.75, chordBeats * 0.94);
      if (bar % 8 === 0 || (pass === 1 && bar === 12)) note('drums', 'cymbal', null, 0.55, 4, { pan: 0.3 });
    }
    // The low end breathes in between the kicks.
    if (energy >= 0.5 && !drop) note('bass', 'sub', root, hit('0076007600760076', step) * 0.8, 0.24);
    const v = hit(['9374837493748375', '9040704390407043', '9374939483749395'][pass], step);
    if (v) {
      const i = Number(['0010200100102013', '0000100200001003', '0012001200120123'][pass][step]);
      note('pulse', 'pluck', [root, root + 12, fifth(chord, root), pick(chordTones(chord, root + 12, root + 24), 1)][i], v * 0.95, 0.4, { pan: step % 2 ? 0.3 : -0.3 });
    }
    if (step % 2 === 0 || energy > 0.46) {
      const tones = chordTones(chord, 64, 90);
      const i = ROLL[(pass === 1 ? 31 - step : step + (bar % 2) * 6) % 16];
      note('arp', 'pluck', pick(tones, i), (step % 3 === 0 ? 0.66 : 0.42) + rand() * 0.08, 0.7, { pan: spread(i, 7, 0.8) });
    }
    if (pass !== 1 || bar % 2) {
      const high = ladder('neon', chord, 79, 96);
      if ((bar * 16 + step) % 6 === 0) note('arp', 'glass', high[(bar * 5 + step) % high.length], 0.5, 3, { pan: rand() * 1.6 - 0.8 });
    }
    note('perc', 'hat', null, hit('3050305030503054', step), 0.5, { pan: 0.35 });
    note('perc', 'rim', null, hit(bar % 2 ? '0030040000300405' : '0030040000300400', step), 0.5, { pan: -0.4 });
    note('perc', 'kick', null, drop ? 0 : hit('7000700070007000', step) * 0.75, 1);
    if (drop) {
      note('drums', 'boom', null, step === 0 && bar === 8 ? 0.8 : 0, 4);
      note('drums', 'snare', null, bar < 10 ? 0 : hit(bar === 10 ? '3000300030003000' : '4040404056667789', step), 1);
    } else {
      note('drums', 'kick', null, hit(bar % 4 === 3 ? '9000900090009060' : '9000900090009000', step), 1);
      note('drums', 'snare', null, hit(bar % 8 === 7 ? '0000900000609679' : '0000900000009000', step), 1, { pan: 0.05 });
      note('drums', 'clap', null, hit('0000800000008000', step), 1, { pan: -0.1 });
      note('drums', 'hat', null, hit('0090009000900093', step), 0.5, { pan: -0.3 });
    }
    if (bar % 8 === 7) note('drums', 'taikoMid', null, hit('0000000000070678', step), 1, { pan: 0.25 });
    if (theme) {
      if (pass === 1) {
        note('lead', 'glass', theme.midi + 12, 0.95, 3, { pan: -0.15 });
        note('lead', 'pluck', theme.midi, 1, theme.beats, { pan: 0.15 });
        note('lead', 'flute', theme.midi + 12, 0.4, theme.beats * 0.96);
      } else {
        note('lead', 'saw', theme.midi, 1, theme.beats * 0.94, { pan: -0.12 });
        note('lead', 'pluck', theme.midi + 12, 0.7, theme.beats, { pan: 0.25 });
      }
      if (pass === 2) note('lead', 'saw', under(chord, theme.midi), 0.55, theme.beats * 0.94, { pan: 0.35 });
      if (pass !== 1) note('hint', 'glass', theme.midi + 12, 0.55, 3, { pan: 0.2 });
    }
  },

  ember({ bar, step, cycle, chord, chordStart, chordBeats, voicing, theme, note, energy, rand }) {
    const pass = cycle % 3;
    const drop = pass === 1 && bar >= 8 && bar < 12;
    const root = bassNote(chord);
    if (chordStart) {
      voicing.forEach((midi, i) => {
        note('pad', 'strings', midi - 12, 0.62, chordBeats + 0.4, { pan: spread(i, voicing.length, 0.7) });
        note('pad', 'choir', midi, bar < 8 ? 0.3 : 0.46, chordBeats + 0.4, { pan: -spread(i, voicing.length, 0.8) });
      });
      note('bass', 'sub', root, energy > 0.5 ? 0.42 : 0.72, chordBeats * 0.95);
    }
    if (energy > 0.5) note('bass', 'bass', root, hit(drop ? '9000000000000000' : '9000009000708000', step), 0.8);
    // Threes across the four, so the ground never sits still.
    const drive = hit(['9559559559559576', '9050905090509057', '9559559595595957'][pass], step);
    if (drive) {
      const tones = chordTones(chord, 43, 64);
      const i = Number(['0010020010020123', '0010201020102010', '0010020100201021'][pass][step]);
      note('pulse', 'spiccato', pick(tones, i), drive, 0.34, { pan: -0.4 });
      note('pulse', 'spiccato', pick(tones, i) - 12, drive * 0.5, 0.3, { pan: 0.35 });
    }
    if (step % 2 === 0) {
      const tones = chordTones(chord, 62, 88);
      const i = ROLL[(step + (bar % 2 ? 8 : 0) + pass * 4) % 16];
      note('arp', 'spiccato', pick(tones, i), step % 6 === 0 ? 0.72 : 0.46, 0.4, { pan: spread(i, 7, 0.6) });
    }
    if (step % 4 === 2 && rand() < 0.18) {
      const sparks = ladder('ember', chord, 84, 98);
      note('arp', 'glass', sparks[Math.floor(rand() * sparks.length)], 0.32, 2, { pan: rand() * 1.4 - 0.7 });
    }
    note('perc', 'taiko', null, hit(drop ? '9000000000006000' : ['9004007004009050', '9000906000907060'][bar % 2], step), 1, { pan: -0.12 });
    note('perc', 'anvil', null, hit(bar % 2 ? '0000600000006005' : '0000600000006000', step), 1, { pan: 0.4 });
    if (bar >= 8 && bar % 2 && bar < 12 && (step === 0 || step === 6)) {
      [root, fifth(chord, root)].forEach((midi) => note('perc', 'brass', midi + 12, 0.62, 0.7, { pan: 0.15 }));
    }
    if (drop) {
      note('drums', 'boom', null, step === 0 ? 0.85 : 0, 4);
      note('drums', 'taikoMid', null, bar < 11 ? 0 : hit('4040505060667789', step), 1, { pan: 0.25 });
    } else {
      if (step === 0 && bar % 4 === 0) note('drums', 'boom', null, 0.85, 4);
      if (step === 0 && (bar % 8 === 0 || bar === 12)) note('drums', 'cymbal', null, 0.55, 4, { pan: -0.3 });
      note('drums', 'kick', null, hit('9000000090000000', step), 1);
      note('drums', 'taikoMid', null, hit(bar % 8 === 7 ? '0060700634567899' : ['0050060500600507', '0060050700500676'][bar % 2], step), 1, { pan: 0.28 });
      note('drums', 'slap', null, hit(bar % 4 === 3 ? '0000900000009067' : '0000900000009000', step), 1, { pan: -0.2 });
    }
    if (theme) {
      const length = theme.beats * 0.95;
      note('lead', pass === 1 ? 'horn' : 'brass', theme.midi - 12, 0.92, length, { pan: 0.12 });
      note('lead', 'horn', theme.midi, 0.6, length, { pan: -0.25 });
      // Flat out, the dark tune grows a bright top and a second voice.
      if (energy > 0.8) {
        note('lead', 'brass', theme.midi, 0.62, length, { pan: -0.1 });
        if (pass !== 0) note('lead', 'horn', under(chord, theme.midi), 0.6, length, { pan: 0.35 });
        if (pass === 2) note('lead', 'flute', theme.midi + 12, 0.5, length, { pan: 0.2 });
      }
      if (pass !== 1) note('hint', 'glass', theme.midi, 0.5, 3, { pan: -0.2 });
    }
  },

  tide({ bar, step, cycle, chord, chordStart, chordBeats, voicing, theme, note, energy, rand }) {
    const pass = cycle % 3;
    const drop = pass === 1 && bar >= 8 && bar < 12;
    const root = bassNote(chord);
    if (chordStart) {
      voicing.forEach((midi, i) => {
        note('pad', 'choir', midi, 0.6, chordBeats + 0.5, { pan: spread(i, voicing.length, 0.7) });
        note('pad', 'strings', midi + 12, 0.2, chordBeats + 0.3, { pan: -spread(i, voicing.length, 0.8) });
      });
      if (energy < 0.5 || drop) note('bass', 'sub', root, 0.75, chordBeats * 0.92);
      if (bar % 8 === 0 || (pass === 1 && bar === 12)) note('drums', 'cymbal', null, 0.45, 4, { pan: 0.25 });
    }
    if (energy >= 0.5 && !drop) {
      const v = hit('9000008000706000', step);
      if (v) note('bass', 'bass', step === 6 ? fifth(chord, root) : step === 10 ? root + 12 : root, v, step === 0 ? 1.2 : 0.6);
    }
    const p = hit(['9006009006009060', '9040604090406040', '9060096009600960'][pass], step);
    if (p) note('pulse', 'marimba', pick(chordTones(chord, 52, 76), [0, 2, 1, 3, 2, 4, 3, 1][(step + bar) % 8]), p * 0.95, 1, { pan: -0.3 });
    // A small guitar on the off beats, and drops of water over it.
    const strum = hit(bar % 2 ? '0060007000600705' : '0060007000600070', step);
    if (strum) chordTones(chord, 64, 81).slice(0, 3).forEach((midi, i) => note('arp', 'harp', midi, strum * 0.7, 0.5, { late: i * 0.013, pan: 0.35 + i * 0.05 }));
    if (step % 2 === 0 ? pass !== 1 || step % 4 === 0 : energy > 0.55) {
      const tones = ladder('tide', chord, 76, 95);
      const i = ROLL[(step + (bar % 2) * 5 + pass * 3) % 16];
      note('arp', pass === 1 ? 'glass' : 'marimba', pick(tones, i), (step % 3 === 0 ? 0.6 : 0.36) + rand() * 0.08, 0.8, { pan: spread(i, 7, -0.65) });
    }
    note('perc', 'shaker', null, hit('6283628362836284', step), 0.5, { pan: 0.4 });
    note('perc', 'conga', null, hit(bar % 4 === 3 ? '0050060800500868' : '0050060800500800', step), 1, { pan: -0.3 });
    note('perc', 'congaLow', null, hit('5000000050000077', step), 1, { pan: -0.15 });
    if (drop) {
      note('drums', 'conga', null, bar < 11 ? 0 : hit('4004004050556789', step), 1, { pan: -0.2 });
    } else {
      note('drums', 'kick', null, hit('9000600080006000', step), 1);
      note('drums', 'clap', null, hit(bar % 8 === 7 ? '0000800000008608' : '0000800000008000', step), 1, { pan: 0.08 });
      note('drums', 'rim', null, hit(bar % 2 ? '0000800080000000' : '9009009000000000', step), 0.5, { pan: 0.45 });
      note('drums', 'hat', null, hit('0070007000700073', step), 0.5, { pan: -0.35 });
      if (bar % 8 === 7) note('drums', 'frame', null, hit('0000000070707889', step), 1, { pan: 0.2 });
    }
    if (theme) {
      const length = theme.beats * 0.96;
      if (pass === 1) {
        note('lead', 'marimba', theme.midi, 1, theme.beats, { pan: -0.15 });
        note('lead', 'glass', theme.midi + 12, 0.7, 3, { pan: 0.2 });
        note('lead', 'horn', theme.midi - 12, 0.6, length, { pan: 0.1 });
      } else {
        note('lead', 'flute', theme.midi, 0.85, length, { pan: -0.12 });
        note('lead', 'marimba', theme.midi, 0.8, theme.beats, { pan: 0.12 });
        note('lead', 'horn', theme.midi - 12, 0.55, length, { pan: 0.2 });
      }
      if (pass === 2) note('lead', 'flute', under(chord, theme.midi), 0.55, length, { pan: 0.35 });
      if (pass !== 1) note('hint', 'glass', theme.midi, 0.55, 3, { pan: 0.2 });
    }
  },

  // A bass that leaps octaves like an engine, arpeggios that climb out of sight, and a choir a very long way off.
  cosmos({ bar, step, cycle, chord, chordStart, chordBeats, voicing, theme, note, energy, rand }) {
    const pass = cycle % 3;
    const drop = pass === 1 && bar >= 8 && bar < 12;
    const root = bassNote(chord);
    if (chordStart) {
      voicing.forEach((midi, i) => {
        note('pad', 'aurora', midi + 12, 0.62, chordBeats + 0.9, { pan: spread(i, voicing.length, 0.95) });
        note('pad', 'choir', midi, bar < 8 ? 0.32 : 0.5, chordBeats + 0.6, { pan: -spread(i, voicing.length, 0.6) });
      });
      if (energy < 0.5 || drop) note('bass', 'sub', root, 0.8, chordBeats * 0.95);
      if (bar % 8 === 0 || (pass === 1 && bar === 12)) note('drums', 'cymbal', null, 0.5, 4, { pan: -0.25 });
    }
    // Eighths that jump an octave. The deep one breathes in between the kicks.
    if (energy >= 0.5 && !drop) {
      const v = hit(['7060807070608078', '8060706080607060', '7060807870608077'][pass], step);
      if (v) note('bass', 'bass', step % 4 === 2 || step === 15 ? root + 12 : step === 11 ? fifth(chord, root) : root, v, 0.42);
      if (step % 4 === 2) note('bass', 'sub', root, 0.66, 0.36);
    }
    // Chords cut into threes across the four, thrown from side to side.
    const stab = hit(['9009009009006060', '9000060090000600', '9009060090090609'][pass], step);
    if (stab) chordTones(chord, 53, 72).slice(1, 3).forEach((midi) => note('pulse', 'pluck', midi, stab * 0.72, 0.5, { pan: (step + bar) % 2 ? 0.45 : -0.45 }));
    if (step % 2 === 0 || energy > 0.46) {
      const tones = chordTones(chord, 65, 93);
      // Up two, back one, further every bar of four.
      const i = [0, 2, 1, 3, 2, 4, 3, 5, 4, 6, 5, 7, 6, 8, 7, 9][pass === 1 ? 15 - step : step] + (bar % 4 === 3 ? 1 : 0);
      note('arp', 'pluck', pick(tones, i), (step % 4 === 0 ? 0.62 : 0.38) + rand() * 0.08, 0.6, { pan: spread(step, 16, 0.7) });
    }
    if ((bar * 16 + step) % (pass === 2 ? 3 : 6) === 0) {
      const high = ladder('cosmos', chord, 79, 98);
      note('arp', 'glass', high[(bar * 3 + step * 2) % high.length], 0.42, 3, { pan: rand() * 1.8 - 0.9 });
    }
    note('perc', 'hat', null, hit('4030503040305034', step), 0.5, { pan: 0.35 });
    note('perc', 'shaker', null, hit(bar % 2 ? '0305030503050306' : '0303030503030305', step), 0.5, { pan: -0.4 });
    note('perc', 'kick', null, drop ? hit('7007000000000000', step) * 0.8 : hit('7000700070007000', step) * 0.7, 1);
    if (drop) {
      // Everything lets go for four bars, and falls back in.
      note('drums', 'boom', null, step === 0 && bar % 2 === 0 ? 0.8 : 0, 4);
      note('drums', 'snare', null, bar < 11 ? 0 : hit('4040404055667789', step), 1);
    } else {
      note('drums', 'kick', null, hit(bar % 4 === 3 ? '9000900090009005' : '9000900090009000', step), 1);
      note('drums', 'snare', null, hit(bar % 8 === 7 ? '0000900000709679' : '0000900000009000', step), 1, { pan: 0.05 });
      note('drums', 'clap', null, hit(bar % 4 === 3 ? '0000700000007006' : '0000700000007000', step), 1, { pan: -0.12 });
      note('drums', 'hat', null, hit('0080008000800084', step), 0.5, { pan: -0.3 });
      if (step === 0 && bar % 8 === 0) note('drums', 'boom', null, 0.7, 4);
      if (bar % 8 === 7) note('drums', 'taikoMid', null, hit('0000000060600789', step), 1, { pan: 0.3 });
    }
    if (theme) {
      const length = theme.beats * 0.95;
      if (pass === 1) {
        note('lead', 'glass', theme.midi + 12, 1, 3, { pan: -0.15 });
        note('lead', 'horn', theme.midi, 0.7, length, { pan: 0.12 });
        note('lead', 'flute', theme.midi + 12, 0.45, length);
      } else {
        note('lead', 'saw', theme.midi, 0.95, length, { pan: -0.12 });
        note('lead', 'flute', theme.midi + 12, 0.5, length, { pan: 0.22 });
        note('lead', 'glass', theme.midi + 12, 0.4, 3, { pan: 0.3 });
      }
      if (pass === 2) note('lead', 'saw', under(chord, theme.midi), 0.5, length, { pan: 0.35 });
      if (pass !== 1) note('hint', 'glass', theme.midi + 12, 0.58, 4, { pan: 0.18 });
    }
  },
};

// All notes that start on one sixteenth. `beats` is length, `late` is seconds of strum offset.
export function arrange(moodName, stepIndex, energy = 1, rand = Math.random) {
  const { bars, tune } = MOODS[moodName];
  const step = stepIndex % STEPS_PER_BAR;
  const absoluteBar = Math.floor(stepIndex / STEPS_PER_BAR);
  const bar = absoluteBar % bars.length;
  const split = bars[bar].length > 1;
  const chord = chordAt(moodName, bar, step);
  const motif = tune.find((m) => m.bar === bar && m.beat * 4 === step);
  const notes = [];
  PARTS[moodName]({
    bar,
    step,
    cycle: Math.floor(absoluteBar / bars.length),
    chord,
    chordStart: step === 0 || (split && step === 8),
    chordBeats: split ? 2 : 4,
    voicing: VOICINGS[moodName][bar][split && step >= 8 ? 1 : 0],
    theme: motif && { midi: degreeToMidi(moodName, motif.degree, chord), beats: motif.beats },
    energy,
    rand,
    note(layer, inst, midi, vel, beats, extra) {
      if (vel > 0) notes.push({ layer, inst, midi, vel, beats, pan: 0, late: 0, ...extra });
    },
  });
  return notes;
}

const scorer = () => {
  const notes = [];
  const note = (inst, midi, vel, at, length, pan = 0) => notes.push({ inst, midi, vel, at, length, pan });
  const swell = (inst, midis, at, length, vel) => midis.forEach((m, i) => note(inst, m, vel, at, length, spread(i, midis.length, 0.7)));
  return { notes, note, swell };
};

export const MEDALS = ['none', 'bronze', 'silver', 'gold', 'author'];

// Every course ends in D major on the theme. Each medal adds players. Times and lengths in seconds.
export function fanfare(medal) {
  const tier = Math.max(0, MEDALS.indexOf(medal));
  const { notes, note, swell } = scorer();
  const theme = tier
    ? [[57, 0, 0.2], [62, 0.2, 0.2], [64, 0.4, 0.2], [69, 0.6, 0.75], [66, 1.4, 0.36], [74, 1.8, 2.6]]
    : [[57, 0, 0.5], [62, 0.35, 0.5], [64, 0.7, 0.6], [62, 1.25, 2]];
  for (const [midi, at, length] of theme) {
    note('harp', midi + 12, 0.75, at, 2.5, -0.15);
    if (tier) note('horn', midi, 0.9, at, length, 0.1);
    if (tier >= 2) note('horn', midi - 12, 0.55, at, length, -0.3);
    if (tier >= 3) note('flute', midi + 12, 0.65, at, length, 0.25);
    if (tier >= 4) note('glass', midi + 24, 0.4, at, 3, 0.35);
  }
  const end = tier ? 1.8 : 1.25;
  swell('choir', [57, 62, 66, 69], end, 3.4, tier >= 3 ? 0.9 : 0.5);
  note('sub', 38, 0.8, end, 3);
  if (tier) {
    swell('strings', [55, 59, 62, 67], 0.6, 1.1, 0.4);
    swell('strings', [50, 57, 62, 66], end, 3, 0.5);
    note('taiko', null, 0.85, end, 1);
  }
  if (tier >= 2) {
    note('taiko', null, 0.7, 0.6, 1);
    [1.4, 1.5, 1.6, 1.7].forEach((at, i) => note('taikoMid', null, 0.4 + i * 0.13, at, 1, 0.2));
    [62, 66, 69, 74, 78, 81].forEach((m, i) => note('harp', m, 0.5, end + 0.05 + i * 0.07, 2.5, spread(i, 6, 0.6)));
  }
  if (tier >= 3) {
    note('cymbal', null, 0.8, end, 4, 0.2);
    note('boom', null, 0.7, end, 3);
  }
  if (tier >= 4) {
    swell('choir', [74, 78, 81], end, 3.4, 0.6);
    [86, 90, 93, 98, 93, 98].forEach((m, i) => note('glass', m, 0.36, end + 0.5 + i * 0.12, 3, spread(i, 6, 0.8)));
    [2.4, 2.7, 3.0].forEach((at) => note('taiko', null, 0.55, at, 1, -0.1));
  }
  return notes;
}

// The end of a race, also in D major. First place gets a herald's call into the theme, second and
// third a warm one, and everybody else a kind word. Times and lengths in seconds.
export function podium(place) {
  const rank = place >= 1 ? Math.min(4, Math.floor(place)) : 4;
  const { notes, note, swell } = scorer();
  if (rank === 1) {
    const call = [[57, 0, 0.11], [57, 0.13, 0.11], [57, 0.26, 0.11], [62, 0.4, 0.26], [64, 0.7, 0.26], [69, 1, 0.55], [66, 1.6, 0.26], [74, 1.9, 2.7]];
    for (const [midi, at, length] of call) {
      note('brass', midi, 0.95, at, length, 0.1);
      note('horn', midi - 12, 0.6, at, length, -0.3);
      note('flute', midi + 12, 0.6, at, length, 0.25);
      if (at >= 0.4) note('glass', midi + 24, 0.4, at, 3, 0.35);
    }
    swell('brass', [50, 57, 62], 0.4, 0.5, 0.45);
    swell('brass', [52, 57, 61], 1, 0.8, 0.45);
    swell('brass', [50, 57, 66], 1.9, 2.4, 0.55);
    swell('choir', [57, 62, 66, 69, 74, 78], 1.9, 3.6, 0.8);
    swell('strings', [62, 66, 69, 74], 1.9, 3.2, 0.5);
    [0, 0.13, 0.26].forEach((at) => note('snare', null, 0.6, at, 1, 0.1));
    [0.4, 1, 1.9, 2.5, 2.8, 3.1].forEach((at, i) => note('taiko', null, i < 3 ? 0.9 : 0.6, at, 1, -0.1));
    [1.4, 1.5, 1.6, 1.7, 1.8].forEach((at, i) => note('taikoMid', null, 0.4 + i * 0.12, at, 1, 0.2));
    note('cymbal', null, 0.6, 0.4, 4, -0.2);
    note('cymbal', null, 0.9, 1.9, 4, 0.2);
    note('boom', null, 0.8, 1.9, 3);
    note('sub', 38, 0.8, 1.9, 3);
    [74, 78, 81, 86, 90, 93, 98].forEach((m, i) => note('harp', m, 0.5, 1.95 + i * 0.06, 2.5, spread(i, 7, 0.7)));
    return notes;
  }
  const warm = rank < 4;
  const line = [
    [[62, 0, 0.26], [64, 0.28, 0.26], [69, 0.56, 0.6], [66, 1.2, 0.26], [69, 1.5, 2.4]],
    [[62, 0, 0.28], [66, 0.3, 0.28], [64, 0.6, 0.4], [62, 1.05, 2.2]],
    [[69, 0, 0.5], [66, 0.32, 0.5], [64, 0.64, 0.5], [62, 0.96, 1.8]],
  ][rank - 2];
  const end = line.at(-1)[1];
  for (const [midi, at, length] of line) {
    note('harp', midi + 12, 0.8, at, 2.5, -0.15);
    note('marimba', midi, 0.6, at, 1, 0.2);
    if (warm) note('horn', midi, 0.85, at, length, 0.1);
    if (rank === 2) note('flute', midi + 12, 0.6, at, length, 0.25);
  }
  swell('choir', [57, 62, 66, 69], end, 3, warm ? 0.7 : 0.55);
  note('sub', 38, 0.75, end, 2.6);
  if (warm) {
    swell('strings', [50, 57, 62, 66], end, 2.8, 0.5);
    note('taiko', null, rank === 2 ? 0.85 : 0.65, end, 1);
    [74, 78, 81, 86].slice(0, 6 - rank).forEach((m, i) => note('harp', m, 0.5, end + 0.06 + i * 0.08, 2.5, spread(i, 4, 0.6)));
  }
  if (rank === 2) note('cymbal', null, 0.6, end, 4, 0.2);
  return notes;
}
