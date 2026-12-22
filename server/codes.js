// Room codes that can be said out loud: a consonant and a vowel in turn, like TAKU or EMUD.
const HARD = 'BDFGHJKLMNPRSTVWZ', SOFT = 'AEU';
const SHAPES = [[HARD, SOFT, HARD, SOFT], [SOFT, HARD, SOFT, HARD]];
const RUDE = /ANAL|ANUS|ARAB|BUTA|DAGE|DEGA|EFAG|FAG|FAP|FUDA|FUDE|FUK|FUT|GAZA|HATE|JAP|JEW|KAKA|KEKA|KUK|KUL|KURE|KUS|MUDA|NAZ|NEG|NEKR|NUDE|PAK|PEDA|PEDE|PEN|PUBE|PUKE|PUP|PUS|PUT|RAPE|SEK|SEM|SUK|TETA|TETE|UZEB|WUS|ZEB/;

export function newCode(taken, random) {
  for (;;) {
    const code = SHAPES[Math.floor(random() * SHAPES.length)].map((set) => set[Math.floor(random() * set.length)]).join('');
    if (!RUDE.test(code) && !taken.has(code)) return code;
  }
}
