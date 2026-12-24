// Builds every sound and song in the game from recordings. Needs ffmpeg on the PATH.
// node tools/audio.mjs [name ...]   only those names, or all of them
// Writes public/audio, src/audio/library.js and CREDITS.md. Downloads are kept in node_modules/.cache/audio.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { MUSIC, SOUNDS, SOURCES } from './audio-recipe.mjs';

const RATE = 44100;
const LEAD = 0.15; // seconds of the loop repeated on both sides, so the padding an mp3 adds never lands in the loop
const root = new URL('../', import.meta.url);
const cache = new URL('node_modules/.cache/audio/', root);
const out = new URL('public/audio/', root);
for (const dir of [cache, new URL('sfx/', out), new URL('music/', out)]) mkdirSync(dir, { recursive: true });

const only = new Set(process.argv.slice(2));
const wanted = (name) => !only.size || only.has(name);

function ffmpeg(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-v', 'error', '-y', ...args]);
    const chunks = [];
    let error = '';
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.on('data', (chunk) => { error += chunk; });
    child.on('error', reject);
    child.on('close', (code) => (code ? reject(new Error(error || `ffmpeg ${code}`)) : resolve(Buffer.concat(chunks))));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

const floats = (buffer) => new Float32Array(buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.length));
const bytes = (data) => Buffer.from(data.buffer, data.byteOffset, data.byteLength);

const downloads = new Map();
function fetched(id) {
  if (!downloads.has(id)) downloads.set(id, download(id));
  return downloads.get(id);
}

async function download(id) {
  const { url } = SOURCES[id] ?? {};
  if (!url) throw new Error(`no source called ${id}`);
  const file = new URL(`${String(id).replace(/[^\w.-]/g, '_')}${url.match(/\.\w+$/)[0]}`, cache);
  if (!existsSync(file)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} for ${url}`);
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
  }
  return fileURLToPath(file);
}

// A layer is [source, from, seconds, { gain in dB, rate, at, hp, lp, treble, fadeIn, fadeOut, declick }].
async function mix(layers) {
  const inputs = [];
  const chains = [];
  for (const [i, [id, from, length, { gain = 0, rate = 1, at = 0, hp, lp, treble, fadeIn = 0.002, fadeOut = 0.05, declick } = {}]] of layers.entries()) {
    inputs.push('-ss', `${from}`, '-t', `${length}`, '-i', await fetched(id));
    const lasts = length / rate;
    chains.push(`[${i}:a]${[
      declick && 'adeclick=w=20:o=75:t=1.5', `aresample=${RATE}`, 'aformat=channel_layouts=mono', `asetrate=${Math.round(RATE * rate)}`, `aresample=${RATE}`,
      hp && `highpass=f=${hp}`, lp && `lowpass=f=${lp}`, treble && `highshelf=f=1500:g=${treble}`,
      `afade=t=in:d=${fadeIn}`, `afade=t=out:st=${Math.max(0, lasts - fadeOut)}:d=${fadeOut}`, `volume=${gain}dB`, at && `adelay=${Math.round(at * 1000)}`,
    ].filter(Boolean).join(',')}[l${i}]`);
  }
  const joined = `${chains.join(';')};${layers.map((_, i) => `[l${i}]`).join('')}amix=inputs=${layers.length}:normalize=0:duration=longest`;
  return floats(await ffmpeg([...inputs, '-filter_complex', joined, '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', '-']));
}

// Loudness the way the ear weighs it (ITU-R BS.1770, coefficients for 48 kHz are close enough here), over the loudest 200 ms.
function loudness(x) {
  const pass = (data, [b0, b1, b2, a1, a2]) => {
    const y = new Float32Array(data.length);
    let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
    for (let i = 0; i < data.length; i++) {
      y[i] = b0 * data[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = data[i]; y2 = y1; y1 = y[i];
    }
    return y;
  };
  const y = pass(pass(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621]);
  const span = RATE * 0.2;
  let most = 0;
  for (let from = 0; from < y.length; from += span / 4) {
    let sum = 0;
    for (let i = from; i < Math.min(y.length, from + span); i++) sum += y[i] * y[i];
    most = Math.max(most, sum / span);
  }
  return 10 * Math.log10(most + 1e-12);
}

// Folds the end into the start with an equal-power crossfade.
function looped(x, seconds, cross) {
  const length = Math.round(seconds * RATE);
  const over = Math.round(cross * RATE);
  const body = x.slice(0, length);
  for (let i = 0; i < over; i++) {
    const t = (i / over) * (Math.PI / 2);
    body[i] = x[i] * Math.sin(t) + x[length + i] * Math.cos(t);
  }
  const lead = Math.round(LEAD * RATE);
  const file = new Float32Array(length + 2 * lead);
  for (let i = 0; i < file.length; i++) file[i] = body[(i - lead + length) % length];
  return file;
}

async function bakeSound(name, { layers, loud = -14, loop, cross = 0.4 }) {
  let data = await mix(layers);
  if (loop) data = looped(data, loop, cross);
  const gain = 10 ** ((loud - loudness(data)) / 20);
  await ffmpeg(['-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-i', '-', '-af', `volume=${gain},alimiter=limit=0.89:attack=0.5:release=40:level=false`,
    '-c:a', 'libmp3lame', '-b:a', '96k', fileURLToPath(new URL(`sfx/${name}.mp3`, out))], bytes(data));
}

// A slow hand on the fader brings soft openings up over the wind and leaves the shape of each phrase alone.
const RIDE = 'dynaudnorm=f=500:g=31:p=0.7:m=3';

async function bakeTrack(name, { source, from, to, fadeIn = 0.02, loud = -16 }) {
  const file = await fetched(source);
  const cut = ['-ss', `${from}`, '-to', `${to}`, '-i', file];
  const seconds = to - from;
  const measured = await new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-hide_banner', '-nostats', ...cut, '-af', `${RIDE},ebur128`, '-f', 'null', '-']);
    let log = '';
    child.stderr.on('data', (chunk) => { log += chunk; });
    child.on('close', () => resolve(Number(log.match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:)/)?.[1])));
    child.on('error', reject);
  });
  await ffmpeg([...cut, '-af', `${RIDE},volume=${loud - measured}dB,alimiter=limit=0.89:attack=3:release=80:level=false,afade=t=in:d=${fadeIn},afade=t=out:st=${seconds - 0.4}:d=0.4`,
    '-ar', `${RATE}`, '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '128k', '-map_metadata', '-1', fileURLToPath(new URL(`music/${name}.mp3`, out))]);
}

// Which seven notes the music uses at each moment, written as the major key that has them.
async function keysOf(name) {
  const rate = 11025;
  const x = floats(await ffmpeg(['-i', fileURLToPath(new URL(`music/${name}.mp3`, out)), '-ac', '1', '-ar', `${rate}`, '-f', 'f32le', '-']));
  const size = 8192;
  const hop = rate;
  const notes = Array.from({ length: 41 }, (_, i) => 45 + i);
  const window = Float32Array.from({ length: size }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
  const scores = [];
  for (let from = 0; from + size <= x.length; from += hop) {
    const chroma = new Float64Array(12);
    for (const note of notes) {
      const c = 2 * Math.cos((2 * Math.PI * 440 * 2 ** ((note - 69) / 12)) / rate);
      let a = 0; let b = 0;
      for (let i = 0; i < size; i++) { const s = window[i] * x[from + i] + c * a - b; b = a; a = s; }
      chroma[note % 12] += Math.sqrt(Math.max(0, a * a + b * b - c * a * b));
    }
    const total = chroma.reduce((sum, v) => sum + v, 1e-9);
    // Notes outside the key count against it, and the fourth and seventh tell neighbouring keys apart.
    scores.push(Array.from({ length: 12 }, (_, key) => [1, -1.2, 1, -1.2, 1, 0.8, -1.2, 1, -1.2, 1, -1.2, 0.8].reduce((sum, w, i) => sum + (w * chroma[(key + i) % 12]) / total, 0)));
  }
  // The best path through the keys, where changing costs as much as three seconds of being clearly wrong.
  const change = 1.5;
  let best = scores[0].slice();
  const back = [];
  for (const row of scores.slice(1)) {
    const top = best.indexOf(Math.max(...best));
    const from = best.map((v, key) => (v >= best[top] - change ? key : top));
    back.push(from);
    best = row.map((v, key) => v + (from[key] === key ? best[key] : best[top] - change));
  }
  const path = [best.indexOf(Math.max(...best))];
  for (const from of back.reverse()) path.unshift(from[path[0]]);
  return path.flatMap((key, i) => (key === path[i - 1] ? [] : [[i, key]]));
}

async function all(jobs) {
  const queue = [...jobs];
  await Promise.all(Array.from({ length: Math.max(2, availableParallelism() >> 1) }, async () => {
    while (queue.length) await queue.shift()();
  }));
}

const files = Object.entries(SOUNDS).flatMap(([name, sound]) => {
  if (sound.notes) return Object.entries(sound.notes).map(([midi, layers]) => ({ name, file: `${name}-${midi}`, bake: { ...sound, layers } }));
  return sound.takes.map((layers, i) => ({ name, file: `${name}-${i + 1}`, bake: { ...sound, layers } }));
});
await all([
  ...files.filter(({ name }) => wanted(name)).map(({ file, bake }) => () => bakeSound(file, bake)),
  ...Object.entries(MUSIC).filter(([name]) => wanted(name)).map(([name, track]) => () => bakeTrack(name, track)),
]);

const keys = {};
await all(Object.keys(MUSIC).map((name) => async () => { keys[name] = await keysOf(name); }));

const sounds = Object.entries(SOUNDS).map(([name, { notes, takes, loop }]) => `  ${name}: ${JSON.stringify({ ...(notes ? { notes: Object.keys(notes).map(Number) } : { takes: takes.length }), ...(loop && { loop }) }).replace(/"(\w+)":/g, ' $1: ').replace(/}$/, ' }')},`);
const tracks = Object.entries(MUSIC).map(([name, { source, then }]) => `  ${name}: { title: ${JSON.stringify(SOURCES[source].title)}, ${then ? `then: '${then}', ` : ''}keys: ${JSON.stringify(keys[name])} },`);
writeFileSync(new URL('src/audio/library.js', root), `// Written by tools/audio.mjs from tools/audio-recipe.mjs. Do not edit.

export const LOOP_START = ${LEAD};

// Files are audio/sfx/<name>-<take or midi note>.mp3. \`loop\` is the length in seconds of what repeats.
export const SOUNDS = {
${sounds.join('\n')}
  cityRise: { takes: 1 },
};

// Files are audio/music/<name>.mp3. \`keys\` is [second, major key as a pitch class] wherever the music changes key.
export const TRACKS = {
${tracks.join('\n')}
};
`);

const used = new Set([...files.flatMap(({ bake }) => bake.layers.map(([id]) => id)), ...Object.values(MUSIC).map(({ source }) => source)]);
const listed = (group) => [...used].map((id) => SOURCES[id]).filter((s) => s.group === group).sort((a, b) => a.title.localeCompare(b.title));
writeFileSync(new URL('CREDITS.md', root), `# Credits

Written by \`node tools/audio.mjs\`. Every sound and song in the game is a recording. The files are cut, layered, levelled and converted to mp3.

## Music

All music is by [Scott Buckley](https://www.scottbuckley.com.au), released under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The credit must stay with the game.

${listed('music').map((s) => `- [${s.title}](${s.page})`).join('\n')}

## Sound effects

The Atlantis city entrance synth was created with OpenAI Sound.

From [Freesound](https://freesound.org) by way of the [FSD50K](https://zenodo.org/records/4060432) collection, released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

${listed('freesound').map((s) => `- [${s.title}](${s.page}) by ${s.author}`).join('\n')}

## Instruments

Drums, cymbals, bells, marimba and piano from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) and [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios, released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
`);

const size = [...files.map(({ file }) => `sfx/${file}`), ...Object.keys(MUSIC).map((name) => `music/${name}`)].map((f) => [f, readFileSync(new URL(`${f}.mp3`, out)).length]);
const mb = (list) => (list.reduce((sum, [, n]) => sum + n, 0) / 1e6).toFixed(1);
console.log(`${files.length} sounds ${mb(size.filter(([f]) => f.startsWith('sfx')))} MB, ${Object.keys(MUSIC).length} tracks ${mb(size.filter(([f]) => f.startsWith('music')))} MB`);
for (const [name, list] of Object.entries(keys)) console.log(name, list.map(([s, k]) => `${s}s ${'C Db D Eb E F Gb G Ab A Bb B'.split(' ')[k]}`).join(', '));
