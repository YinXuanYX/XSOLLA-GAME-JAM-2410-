// A small hard head: one slit of light from ear to ear, a mask like a bow, and a tall V on the brow.
export default {
  back: (c, { fill, tone, both }) => fill(c.line, 'M25.6 14.8H38.4L45.4 20 49.2 27.4 52 27 55.8 31.4V42L52 47.4 49.6 47.2 45.4 55.4 34.6 60.6H29.4L18.6 55.4 14.4 47.2 12 47.4 8.2 42V31.4L12 27 14.8 27.4 18.6 20z')
    + both((side) => fill(tone(c.dye.trim, 0.06), 'M47 29L51.4 28.4 54.2 32V41.4L51.4 45.8 47 45.4z') + fill(side.tip, 'M50 31.4L52.6 33V40.6L50 42.4z')),

  front: (c, { fill, tone, both }) => fill(c.shell.light, 'M26.3 16.3H37.7L44.2 21.3 47.9 30 47.6 38H16.4L16.1 30 19.8 21.3z')
    + fill(c.shell.dark, 'M32 16.3H37.7L44.2 21.3 47.9 30 47.6 38H32z') + fill(tone(c.dye.shell, 0.34), 'M26.3 16.3H32V22H23.6z')
    + fill('#0a0b10', 'M17.5 33H46.5L45 45.5 38 53H26L19 45.5z')
    + fill(c.shell.light, 'M16.4 33.4L14.6 35.6 15.2 45.8 19.5 53.8 24.6 54.4 26.8 50.4 20.4 43.6 19.4 36z') + fill(c.shell.dark, 'M47.6 33.4L49.4 35.6 48.8 45.8 44.5 53.8 39.4 54.4 37.2 50.4 43.6 43.6 44.6 36z')
    + fill(tone(c.dye.visor, 0.12), 'M18 35.4L25 37.6 32 40.8 39 37.6 46 35.4V39.4L39.4 42.6 32 45.4 24.6 42.6 18 39.4z') + fill(tone(c.dye.visor, 0.72), 'M19.4 37L25 39.2 32 42.2 39 39.2 44.6 37V38L39 40.8 32 43.8 25 40.8 19.4 38z')
    + fill(tone(c.dye.trim, 0.14), 'M21.4 45L26 47.2 32 49 38 47.2 42.6 45 41.4 49 36 56H28L22.6 49z') + fill(tone(c.dye.trim, -0.2), 'M32 49L38 47.2 42.6 45 41.4 49 36 56H32z')
    + both(() => fill('#0a0b10', 'M35 50.2L40.8 48 40.2 49.6 35 51.7zM34.8 53L39 51.2 37.9 52.9 34.8 54.4z'))
    + fill(tone(c.dye.suit, 0.12), 'M29.4 52.6H34.6L35.8 56 33.8 59.4H30.2L28.2 56z')
    + fill(tone(c.dye.trim, 0.14), 'M32 33.4L47.2 28.8 47.8 32.6 39.6 35.8 32 38.8 24.4 35.8 16.2 32.6 16.8 28.8z') + fill(tone(c.dye.trim, -0.2), 'M32 33.4L47.2 28.8 47.8 32.6 39.6 35.8 32 38.8z'),

  crest: (c, { fill, tone }) => fill(tone(c.dye.trim, 0.14), 'M33 28.5L48 21.8 55 19.6 47.6 25.8 35 32z') + fill(tone(c.dye.trim, -0.2), 'M34 30.4L55 19.6 47.6 25.8 35 32z')
    + fill(tone(c.dye.trim, 0.14), 'M32.6 24.4L49.6 9 61 1.8 54.6 13.4 36.6 30z') + fill(tone(c.dye.trim, -0.2), 'M34.6 27.4L52 11.4 61 1.8 54.6 13.4 36.6 30z')
    + fill(tone(c.dye.suit, 0.12), 'M32 18.6H35.4L37.6 23.8 35.2 32.4H32z') + fill(tone(c.dye.core, 0.1), 'M32 24.6H34.2V29H32z'),
  fit: 'matrix(0.98 0 0 0.98 0.6 1.4)',
};
