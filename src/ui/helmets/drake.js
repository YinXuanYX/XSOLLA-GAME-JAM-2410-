// The head of a dragon with its mouth wide open, and burning eyes in the dark of it.
const teeth = (c, tone) => tone(c.dye.metal, 0.72);
export default {
  back: (c, { fill, tone, both }) => fill(c.line, 'M32 8.5C45 8.5 52.5 17 53 28L56.5 47C50 54.5 42 58.5 32 58.5S14 54.5 7.5 47L11 28C11.5 17 19 8.5 32 8.5z')
    + both((side) => fill(c.line, 'M48 30L53.5 17.5 55.6 23.4 62.8 23.2 60 29.6 64 35.6 58.6 37.4 58.8 45.2 48 43.5z') + fill(side.shade, 'M49.5 31.5L54 21.6 55 25.2 60 25 58.2 29.7 61.4 34.4 57 35.8 57 42.6 49.5 41z') + fill(side.tip, 'M49.5 33.5L60 25 58.2 29.7 61.4 34.4 49.5 36.5z'))
    + both(() => fill(tone(c.dye.shell, -0.3), 'M32 30H51.4L54.4 46.2C48.8 52 41 56 32 56z') + fill(tone(c.dye.shell, -0.06), 'M44 45.5L49.2 42.5 54.4 46.2 49.8 50.2zM47.6 35.5L52.2 33.5 53.4 40.5 49.8 42z')),

  front: (c, { fill, tone, both }) => fill('#0a0b10', 'M14 30H50L47 50C42 54 22 54 17 50z')
    + both(() => fill(tone(c.dye.visor, -0.25), 'M35.4 45.6L48.6 37 46.6 45.4 40 48z') + fill(tone(c.dye.visor, 0.12), 'M37.4 45L47.2 38.8 45.5 44.4 40.4 46.6z') + fill(tone(c.dye.visor, 0.7), 'M40.4 44.8L45.6 41.4 44.4 44.2 41.6 45.4z'))
    // The lower jaw.
    + both(() => fill(teeth(c, tone), 'M34.4 52.5L36.2 46.8 38.2 52zM40.4 51.6L42 48.6 43.6 50.6z'))
    + fill(tone(c.dye.shell, 0.1), 'M13 36.5L18.4 48.4C23 51.4 41 51.4 45.6 48.4L51 36.5 50 50C45.6 55.4 39 58 32 58S18.4 55.4 14 50z') + fill(tone(c.dye.shell, -0.18), 'M32 50.7C38 50.7 43.4 49.9 45.6 48.4L51 36.5 50 50C45.6 55.4 39 58 32 58z')
    + fill(c.metal, 'M13 36.5L18.4 48.4C23 51.4 41 51.4 45.6 48.4L51 36.5 50.8 40 46.6 49.8C41 53 23 53 17.4 49.8L13.2 40z')
    // The upper jaw with its fangs, and the snout in the middle of it.
    + both(() => fill(teeth(c, tone), 'M33.6 41L35.2 48.4 37.8 39.8zM39.6 36.6L41.4 40.4 42.8 35zM44.4 34.6L45.8 37.4 47.2 34.6z'))
    + fill(tone(c.dye.shell, 0.18), 'M32 10.5C43.4 10.5 50.4 18.4 50.8 28.5L51.6 36.4C46 34.4 41 35.8 38.6 39.6 37.2 42.6 35 44 32 44S26.8 42.6 25.4 39.6C23 35.8 18 34.4 12.4 36.4L13.2 28.5C13.6 18.4 20.6 10.5 32 10.5z')
    + fill(tone(c.dye.shell, -0.12), 'M32 10.5C43.4 10.5 50.4 18.4 50.8 28.5L51.6 36.4C46 34.4 41 35.8 38.6 39.6 37.2 42.6 35 44 32 44z')
    + fill(c.metal, 'M51.6 36.4C46 34.4 41 35.8 38.6 39.6 37.2 42.6 35 44 32 44S26.8 42.6 25.4 39.6C23 35.8 18 34.4 12.4 36.4L12.3 34.8C18.4 32.8 24 34.4 26.6 38.8 27.8 41.4 29.4 42.5 32 42.5S36.2 41.4 37.4 38.8C40 34.4 45.6 32.8 51.7 34.8z')
    // Scutes, brows, nostrils and the horn on its nose.
    + fill(tone(c.dye.shell, -0.3), 'M32 12L36.6 16 32 20.4 27.4 16zM40.4 13.4L44.6 18.2 39.6 21.4 37.4 16.6zM23.6 13.4L26.6 16.6 24.4 21.4 19.4 18.2z')
    + both(() => fill('#0a0b10', 'M34.4 37.4L37.2 35.2 36.6 38.6zM39 30.6L48.6 27.4 45.4 31.6z') + fill(tone(c.dye.shell, -0.42), 'M35 29.8L46.6 22.6 54.6 13.6 52.6 25.4 38.6 32z') + fill(c.metal, 'M35 29.8L38.6 32 52.6 25.4 52.9 23.4 38.4 30z'))
    + fill(tone(c.dye.boots, 0.3), 'M32 19L35.2 34.5H28.8z') + fill(tone(c.dye.boots, -0.2), 'M32 19L35.2 34.5H32z'),

  // Two long horns that sweep up and out, and smaller ones beside them.
  crest: (c, { fill, tone }) => fill(tone(c.dye.boots, 0.22), 'M37.4 14.6C44 13.4 49.4 9.6 51.2 0.8 57 8.4 53.6 18.6 45 22z') + fill(tone(c.dye.boots, -0.22), 'M45 22C53.6 18.6 57 8.4 51.2 0.8 52.8 9.6 49.6 15.6 42.2 19z')
    + fill(tone(c.dye.boots, 0.12), 'M49 22.4C54.4 21.6 58.4 18.4 60.4 12.4 62.4 19.4 58.6 26.2 51.4 28z') + fill(c.metal, 'M37 13.8L40.6 13.4 46.2 20.6 44.6 23z'),
  fit: 'matrix(1.04 0 0 1.04 -1.3 -2.6)',
};
