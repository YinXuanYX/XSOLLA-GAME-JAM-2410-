const pad = (n) => String(n).padStart(2, '0');

// Splitting whole and fraction lets the HUD repaint only the hundredths.
export function timeParts(seconds) {
  const cs = Math.max(0, Math.floor(seconds * 100 + 1e-6));
  const s = Math.floor(cs / 100);
  return [`${Math.floor(s / 60)}:${pad(s % 60)}`, `.${pad(cs % 100)}`];
}

export const formatTime = (seconds) => timeParts(seconds).join('');

export const formatMetres = (m) => `${Math.floor(m).toLocaleString('en-US')} m`;

export function formatDelta(seconds) {
  const abs = Math.abs(seconds);
  const text = abs >= 60 ? formatTime(abs) : abs.toFixed(2);
  return `${seconds < 0 ? '\u2212' : '+'}${text}`;
}

export const formatScore = (course, value) => (course.endless ? formatMetres(value) : formatTime(value));

export const MEDALS = ['bronze', 'silver', 'gold', 'author'];

export const medalName = (medal) => medal.charAt(0).toUpperCase() + medal.slice(1);

export const escapeHtml = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
