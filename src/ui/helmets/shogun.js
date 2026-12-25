// A ribbed bowl with a neck guard, and a red mask under the peak.
export default {
  back: (c, { fill, tone, both }) => fill(c.line, 'M32 8.5C44.5 8.5 52 17 52.6 27L60 47.5C52 53.5 42 56 32 56S12 53.5 4 47.5L11.4 27C12 17 19.5 8.5 32 8.5z')
    + both(() => fill(tone(c.dye.shell, -0.1), 'M32 28H51L57.6 46.6C50 51.6 41 54 32 54z') + fill(tone(c.dye.suit, 0.1), 'M32 34H53.2L54.4 37.6H32zM32 43H56.2L57.6 46.6 55 48.4C47.5 52.3 40 54 32 54V50.5C40 50.5 48 49 55 45.5z'))
    + fill(c.metal, 'M6.6 46C22 54.6 42 54.6 57.4 46L58 48C42 57 22 57 6 48z'),

  front: (c, { fill, tone, both }) => fill(tone(c.dye.trim, 0.12), 'M16 31H48L45.5 46C43 51 38.5 54.5 32 54.5S21 51 18.5 46z')
    + fill(tone(c.dye.trim, -0.28), 'M32 31H48L45.5 46C43 51 38.5 54.5 32 54.5z')
    + fill('#0a0b10', 'M17 30H47L45.8 38.5H36.5L34 42H30L27.5 38.5H18.2z')
    + both(() => fill(c.glass, 'M35.6 37.8L45.5 32.8 44 38.4z'))
    + fill(tone(c.dye.trim, 0.3), 'M30 37H34L36 44.5H28z') + fill('#0a0b10', 'M25 46.2H39L37.5 51H26.5z')
    + fill(c.metal, 'M26 46.2H28.2V48H26zM29 46.2H31.2V48.2H29zM32.8 46.2H35V48.2H32.8zM35.8 46.2H38V48H35.8zM27.5 49.3H30V51H27.5zM34 49.3H36.5V51H34z')
    + fill('#efe8da', 'M30 44.2L20.5 46.5 28 46.3zM34 44.2L43.5 46.5 36 46.3z')
    + fill(tone(c.dye.suit, 0.24), 'M32 10.5C43 10.5 50 18 50.5 28.5H13.5C14 18 21 10.5 32 10.5z') + fill(tone(c.dye.suit, 0.06), 'M32 10.5C43 10.5 50 18 50.5 28.5H32z')
    + both(() => fill(tone(c.dye.suit, 0.4), 'M39 12L43.5 28.5H42L37.8 11.7z')) + fill(c.metal, 'M30.2 15H33.8V28.5H30.2z')
    + fill(tone(c.dye.suit, 0.32), 'M12.5 27.5H51.5L55 32.5C47 29.8 40 29 32 29S17 29.8 9 32.5z') + fill(c.metal, 'M9 32.5C17 29.8 24 29 32 29S47 29.8 55 32.5L55.3 34C47 31.3 40 30.5 32 30.5S17 31.3 8.7 34z')
    + both((side) => fill(c.line, 'M49.5 19.5L59.5 17.5 61.5 28 58.5 34.5 50 32.5z') + fill(side.tip, 'M51 21L58.5 19.5 60 27.8 57.7 32.6 51.3 31.1z') + fill(c.metal, 'M54.7 23.6A2.7 2.7 0 1 0 54.7 29 2.7 2.7 0 0 0 54.7 23.6z')),

  crest: (c, { fill, tone }) => fill(c.metal, 'M32 20.5C40.5 20.5 47 14 47.5 2.5 44 9.5 39 12.8 32 12.8z') + fill(tone(c.dye.metal, -0.24), 'M32 20.5C40.5 20.5 47 14 47.5 2.5 46.5 11.5 41 17.6 32 17.6z') + fill(tone(c.dye.trim, 0.1), 'M32 14.6A3 3 0 0 1 32 20.6z'),
  fit: 'matrix(1.06 0 0 1.06 -1.9 -3.2)',
};
