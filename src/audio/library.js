// Written by tools/audio.mjs from tools/audio-recipe.mjs. Do not edit.

export const LOOP_START = 0.15;

// Files are audio/sfx/<name>-<take or midi note>.mp3. `loop` is the length in seconds of what repeats.
export const SOUNDS = {
  fire: { takes: 3 },
  hit: { takes: 4 },
  release: { takes: 3 },
  reel: { takes: 1, loop: 1.7 },
  wind: { takes: 1, loop: 6.4 },
  rush: { takes: 1, loop: 6 },
  swish: { takes: 4 },
  gust: { takes: 2 },
  boom: { takes: 2 },
  crash: { takes: 2 },
  fall: { takes: 1 },
  swell: { takes: 1 },
  thunder: { takes: 3 },
  rumble: { takes: 2 },
  spark: { takes: 2 },
  pulse: { takes: 1 },
  clang: { takes: 1 },
  drum: { takes: 3 },
  cymbal: { takes: 1 },
  glitter: { takes: 1 },
  crowd: { takes: 1 },
  tick: { takes: 3 },
  tock: { takes: 1 },
  chime: { notes: [72,76,80,84,88,92,96] },
  glock: { notes: [91,96,103] },
  marimba: { notes: [65,72,79,89,96] },
  bell: { notes: [66] },
  placeDawn: { takes: 1, loop: 9 },
  placeStorm: { takes: 1, loop: 9 },
  placeNight: { takes: 1, loop: 7.4 },
  placeNeon: { takes: 1, loop: 9 },
  placeEmber: { takes: 1, loop: 8 },
  placeTide: { takes: 1, loop: 8 },
  placeCosmos: { takes: 1, loop: 9 },
  cityRise: { takes: 1 },
};

// Files are audio/music/<name>.mp3. `keys` is [second, major key as a pitch class] wherever the music changes key.
export const TRACKS = {
  menu: { title: "The Miracle of Flight", keys: [[0,2]] },
  dawn: { title: "Clear Skies", keys: [[0,4],[24,7],[31,4]] },
  storm: { title: "Goliath", keys: [[0,1],[118,8]] },
  night: { title: "Where Stars Fall", keys: [[0,5],[215,0],[233,10]] },
  neon: { title: "Simulacra", keys: [[0,2],[109,11],[127,0],[177,4]] },
  ember: { title: "Ignis", keys: [[0,8],[174,5]] },
  tide: { title: "Ride The Wind", keys: [[0,4],[76,9],[146,6],[150,2],[209,6]] },
  cosmos: { title: "Starfire", keys: [[0,11],[6,2],[85,9],[168,7],[177,2]] },
  gorge: { title: "Race The Sun", keys: [[0,9],[43,7],[188,9],[210,7]] },
  triumph: { title: "Victor Lux", then: 'menu', keys: [[0,0]] },
  success: { title: "Jubilee", then: 'menu', keys: [[0,5]] },
  arrival: { title: "Born Of The Sky", then: 'menu', keys: [[0,4]] },
  rest: { title: "Clear Skies", then: 'menu', keys: [[0,4]] },
};
