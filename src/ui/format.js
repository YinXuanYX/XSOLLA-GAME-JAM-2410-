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

// While you fly. A second decimal would only flicker.
export function formatGap(seconds) {
  const tenths = Math.round(Math.abs(seconds) * 10) / 10, sign = !tenths ? '' : seconds < 0 ? '\u2212' : '+';
  return sign + (tenths < 60 ? tenths.toFixed(1) : timeParts(tenths)[0]);
}

const UNITS = { ms: ['m/s', 1], kmh: ['km/h', 3.6], mph: ['mph', 2.23694] };
// The name of a unit of speed, and how to show metres a second in it.
export function speedUnit(unit) {
  const [name, factor] = UNITS[unit] ?? UNITS.ms;
  return { name, of: (speed) => Math.round(speed * factor) };
}

export const formatScore = (course, value) => (course.endless ? formatMetres(value) : formatTime(value));

export const MEDALS = ['bronze', 'silver', 'gold', 'author'];

export const medalName = (medal) => medal.charAt(0).toUpperCase() + medal.slice(1);

export const escapeHtml = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
