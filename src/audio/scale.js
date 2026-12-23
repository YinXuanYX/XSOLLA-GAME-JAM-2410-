// The notes that ring over a song without clashing: the major pentatonic of the key it is in.
const STEPS = [0, 2, 4, 7, 9];

export function scale(key, low, high) {
  const notes = [];
  for (let midi = low; midi <= high; midi++) if (STEPS.includes((((midi - key) % 12) + 12) % 12)) notes.push(midi);
  return notes;
}

// The key a track is in at `seconds`, from its list of [second, key].
export const keyAt = (keys, seconds) => (keys.findLast(([from]) => from <= seconds) ?? keys[0])[1];

// Gates climb from the first to the last.
export function gateNote(key, index, total) {
  const steps = scale(key, 72, 96);
  const i = Math.max(0, Math.floor(index) || 0);
  if (!(total > 0) || !Number.isFinite(total)) return steps[i % steps.length];
  const position = total > steps.length ? Math.floor((i * steps.length) / total) : i;
  return steps[Math.min(position, steps.length - 1)];
}

// A trail of motes climbs, then circles near the top.
export function moteNote(key, chain) {
  const steps = scale(key, 84, 106);
  const i = Math.max(0, Math.floor(chain) || 0);
  return i < steps.length ? steps[i] : steps[steps.length - 4 + ((i - steps.length) % 4)];
}
