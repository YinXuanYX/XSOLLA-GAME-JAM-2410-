// Slabs of rock round a fire, which looks out through the eyes and the crack of the mouth.
export default {
  back: (c, { fill, tone, both }) => fill(c.line, 'M20 10L44 9 53 16 57 28 55 43 48 53 38 58H25L15 53 8 42 7 27 12 15z')
    + both(() => fill(c.line, 'M46 50L52 38 58 37 63 45 60 57H47z') + fill(tone(c.dye.trim, -0.05), 'M49 51L53 40 57 39 61 46 58.6 55H49z') + fill(tone(c.dye.trim, 0.2), 'M53 40L57 39 61 46 57 45z'))
    + fill(tone(c.dye.shell, 0.15), 'M21 12L43 11 51 17.5 54.5 28 52.5 42 46 51 37 55.5H26L17 51 10.5 41.5 9.5 28 14 17z'),

  front: (c, { fill, tone }) => { const rock = tone(c.dye.suit, 0.12), dim = tone(c.dye.suit, -0.16), pale = tone(c.dye.trim, 0.1); return fill(pale, 'M22 13L31 12.5 30 21 16.5 22.5 15.5 18z') + fill(rock, 'M33 12.3L42.5 12.5 49.5 18 48.5 22.5 32.5 21z')
    + fill(rock, 'M11.5 24.5L31 23 33 25 53 24.5 54 30.5 47 31.5 36 34.5 32 32.5 28 34.5 17 31.5 10.5 30.5z') + fill(dim, 'M33 25L53 24.5 54 30.5 47 31.5 36 34.5 32 32.5z')
    + fill(rock, 'M10.8 32.5L16.5 33.5 23 40.5 21 45.5 14 43.5 11.5 40z') + fill(dim, 'M53.5 32.5L47.5 33.5 41 40.5 43 45.5 50 43.5 52 40z') + fill(rock, 'M29.5 36.5L32 34.8 34.5 36.5 35.5 42 32 43.5 28.5 42z')
    + fill(rock, 'M15.5 46L22 47.5 32 46 42 47.5 48.5 46 45 51 37 54.5H26.5L19 51z') + fill(dim, 'M32 46L42 47.5 48.5 46 45 51 37 54.5H32z')
    + fill('#120a07', 'M16 32.6L28 35.6 27 40 20 39.4zM48 32.6L36 35.6 37 40 44 39.4z') + fill(c.glass, 'M18 33.8L27 36.4 26 38.8 21.2 38.2zM46 33.8L37 36.4 38 38.8 42.8 38.2z')
    + fill(tone(c.dye.visor, 0.1), 'M17.5 44L22.5 46.5 26 43.7 29.5 46.6 33 43.8 36.5 46.6 40 43.7 43.5 46.3 46.5 44 44 48.2 40.3 46 36.5 49 33 46.2 29.5 49 26 46 22 48.6z')
    + fill(tone(c.dye.trim, 0.45), 'M20.5 47.5L22.5 40.5 24.5 47.8zM43.5 47.5L41.5 40.5 39.5 47.8z')
    + fill(tone(c.dye.core, 0.2), 'M31.3 13L32.6 13 31.8 22.5 33.2 24.8 31.6 24.4 30.4 22z'); },

  crest: (c, { fill, tone }) => fill(tone(c.dye.core, 0.05), 'M32 0.5C36 4 38.5 8 38 15H32z') + fill(tone(c.dye.core, 0.62), 'M32 6C34.5 8 35.5 11 35 15H32z')
    + fill(tone(c.dye.suit, -0.1), 'M33 17.5L36.5 7.5 40 17.5z') + fill(tone(c.dye.trim, 0.05), 'M38 17.5L45.5 4 46.5 18.5z') + fill(tone(c.dye.suit, -0.2), 'M42.5 17.8L45.5 4 46.5 18.5z') + fill(tone(c.dye.suit, 0.1), 'M45 19L54 9.5 52 22z'),
  fit: 'matrix(1.08 0 0 1.08 -2.6 -3.4)',
};
