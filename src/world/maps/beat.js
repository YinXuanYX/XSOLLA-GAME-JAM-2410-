// Lanterns every `gap` metres from one distance to another, red and blue in turn.
export const beat = (from, to, gap, opts = {}) => {
  const out = [];
  let side = opts.start ?? 'left';
  for (let s = from; s <= to + 0.01; s += gap) {
    out.push({ s, side, r: opts.r, u: opts.u, ...opts.each });
    side = side === 'left' ? 'right' : 'left';
  }
  return out;
};
