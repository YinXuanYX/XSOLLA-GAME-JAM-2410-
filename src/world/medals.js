const round = (v) => Math.round(v * 10) / 10;
// The times to beat on a course, from how long the bot takes for a clean run.
export const medalsOf = (time) => ({ author: round(time * 1.05), gold: round(time * 1.22), silver: round(time * 1.55), bronze: round(time * 2.3) });
