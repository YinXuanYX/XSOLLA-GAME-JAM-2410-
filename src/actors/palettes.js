import { outfitOf } from '../net/looks.js';

export const ACCENT = { L: 0xff3b4e, R: 0x2f9bff };
// Dyed cloth is deeper than the painted metal, so sunlight does not bleach it to pink.
export const CLOTH = { L: 0xdc1830, R: 0x1a6fe0 };

// The menu and the models share the same colours. The menu can draw every helmet before the 3D engine loads.
export const PALETTES = {
  courier: {
    base: { shell: 0xf4ecdc, suit: 0x4b5b6e, trim: 0x6d4026, boots: 0x27303a, metal: 0xc68a4a, visor: 0x9a4a08, core: 0xffb45a },
    skins: {
      courier: { wash: 0.62 },
      midnight: {
        shell: [0x31489a, 0.8, 0.1], suit: [0x222c56], trim: [0x8d9ab4, 0.9, 0.2], boots: [0x10152b], metal: [0xdfe8f5, 0.75],
        visor: [0x12b9dc, 1, 0, 1.6], core: [0x7feaff, 1, 0, 1], wash: 0.3,
      },
      cinder: {
        shell: [0x554f4c, 0.9], suit: [0x74371f], trim: [0xb0562a, 0.75, 0.3], boots: [0x221c1a], metal: [0xf07c3e, 0.85],
        visor: [0xff4206, 1, 0, 2.4], core: [0xff5a18, 1, 0, 1.2], wash: 0.3,
      },
      frost: {
        shell: [0xf7fcff, 0.8], suit: [0x86b4d2], trim: [0x4f86ad, 0.8], boots: [0x5c86a6], metal: [0xe4f3fc, 0.7],
        visor: [0x6fd0f5, 1, 0, 0.8], core: [0xc4f1ff, 1, 0, 1], wash: 0.55,
      },
      ranger: {
        shell: [0x878c50], suit: [0x64502f], trim: [0x8a5326], boots: [0x33261a], metal: [0xe3b04a, 0.9],
        visor: [0xc99a12, 1, 0, 0.9], core: [0xd6ec6a, 1, 0, 0.9], wash: 0.4,
      },
      blossom: {
        shell: [0xffb0cb, 0.9], suit: [0x9a3f6e], trim: [0xd0708f], boots: [0x5e2745], metal: [0xf0ab93, 0.85],
        visor: [0xd63a86, 1, 0, 1.4], core: [0xffa6cf, 1, 0, 0.9], wash: 0.5,
      },
      gilded: {
        shell: [0xffa81f, 0.5, 0.8, 1, 0.1], suit: [0x26211b], trim: [0x26201a, 0.8], boots: [0x12100e, 0.7], metal: [0xffd98c, 0.55],
        visor: [0x2a1a05, 1, 0, 0.5], core: [0xffe2a0, 1, 0, 1], accents: [null, 0.8, 0.1], wash: 0.12,
      },
      phantom: {
        shell: [0x1b2027, 0.75, 0.1], suit: [0x0c0f14], trim: [0x12161c, 0.8], boots: [0x080a0d], metal: [0xa9e4ff, 1.2, -0.7, 1, 1.1],
        visor: [0x58c8f0, 1, 0, 2], core: [0xc9f5ff, 1, 0, 1.3], accents: [null, 1, 0, 1.6, 0.3], wash: 0.15,
      },
      sugar: {
        shell: [0xfff3f8, 0.62], suit: [0xff9ccb, 0.9], trim: [0x6fdcc4, 0.8], boots: [0x3fae9c, 0.8], metal: [0xfff0c9, 0.6, -0.5],
        visor: [0x36d6c0, 1, 0, 1.5], core: [0xfff0a8, 1, 0, 1], wash: 0.5, magic: 'sprinkles',
      },
      cyberneon: {
        shell: [0x1a1826, 0.4, 0.35], suit: [0x0d0c16, 0.7], trim: [0xff2fc8, 0.7, -0.1, 1, 0.9], boots: [0x0a0a12, 0.5], metal: [0xd8ff3d, 1, -0.75, 1, 1],
        visor: [0xff3fd0, 1, 0, 2.6], core: [0xe6ff8a, 1, 0, 1.2], accents: [null, 0.8, 0, 1.6, 0.4], wash: 0.16, magic: 'pulse',
      },
      abyssal: {
        shell: [0x0f4450, 0.55, 0.25], suit: [0x08232f, 0.8], trim: [0x15706a, 0.7, 0.1], boots: [0x04161d, 0.7], metal: [0x5dffd2, 1.1, -0.7, 1, 0.75],
        visor: [0x22ffc4, 1, 0, 2], core: [0xb6ffe6, 1, 0, 1.2], accents: [null, 1, 0, 1.4, 0.2], wash: 0.2, magic: 'lanterns',
      },
      obsidian: {
        shell: [0x15121b, 0.2, 0.35], suit: [0x1b1118, 0.7], trim: [0x7a1022, 0.6, 0.1], boots: [0x09070b, 0.5], metal: [0xffbf3f, 0.6],
        visor: [0xff1c36, 1, 0, 2.6], core: [0xff6a52, 1, 0, 1.2], accents: [null, 0.7, 0.1, 1.2, 0.1], wash: 0.12, magic: 'cracks',
      },
      solaris: {
        shell: [0xfff0cf, 0.5, 0.25, 1, 0.12], suit: [0xb23a0c, 0.8], trim: [0xffa21f, 0.5, 0.5, 1, 0.15], boots: [0x5b1c08, 0.7], metal: [0xffd75a, 0.7, -0.2, 1, 0.5],
        visor: [0xff7a08, 1, 0, 3], core: [0xfff1b8, 1, 0, 1.6], accents: [null, 0.8, 0, 1.3, 0.15], wash: 0.22, magic: 'corona',
      },
      prismatic: {
        shell: [0xe9e2ff, 0.4, 0.45], suit: [0x3a3752, 0.7, 0.15], trim: [0x9fe9e0, 0.5, 0.4], boots: [0x232136, 0.6], metal: [0xffc4ea, 0.6],
        visor: [0xf2ecff, 1, 0, 1.1], core: [0xffffff, 1, 0, 1.2], accents: [null, 0.8, 0.1, 1.3, 0.1], wash: 0.25, magic: 'film',
      },
    },
  },
  shogun: {
    base: { shell: 0xa01624, suit: 0x17181f, trim: 0x5a0f16, boots: 0x1c2436, metal: 0xe0a83e, visor: 0xffa726, core: 0xffb347 },
    skins: {
      shogun: { wash: 0.85, fx: [0xffa726, 0xffd98a] },
      'shogun-jade': { shell: [0x0f8f6a], suit: [0x10201f], trim: [0x0c4a40], boots: [0x1c2a2c], metal: [0xd8b56a, 0.9], visor: [0x7dffcf], core: [0x8dffd4], wash: 0.8, fx: [0x35d6a0, 0xbfffe6] },
      'shogun-snow': { shell: [0x86b9dc, 0.9], suit: [0xe9eef4, 1, -0.05], trim: [0x3c5f86], boots: [0x44566e], metal: [0xcfd9e6, 0.85], visor: [0x66d9ff], core: [0xa9ecff], wash: 0.8, fx: [0x58c9ff, 0xe6f8ff] },
    },
  },
  orbit: {
    base: { shell: 0xf0641a, suit: 0xc9cac6, trim: 0x9a9fa6, boots: 0x24282f, metal: 0xb9c0c8, visor: 0xf0ae3c, core: 0x8fe8ff },
    skins: {
      orbit: { wash: 0.9, fx: [0xff7a2a, 0xffe6b0] },
      'orbit-eclipse': { shell: [0xd99a2b, 0.75, 0.5], suit: [0x23262e], trim: [0x4a4f5a], boots: [0x121419], metal: [0xe0b768, 0.9], visor: [0x2348c8, 1, -0.15], core: [0xffc45c], wash: 0.85, fx: [0xffa32e, 0xfff0c0] },
      'orbit-mars': { shell: [0x9c3417], suit: [0xc79a6c], trim: [0x6e5a4b], boots: [0x33251f], metal: [0xb9a48e, 1.1], visor: [0x1fa39a, 1, -0.1], core: [0x7dffe6], wash: 0.9, fx: [0x2fd8c0, 0xd8fff2] },
    },
  },
  vanguard: {
    base: { shell: 0xffb210, suit: 0x272b34, trim: 0xcdd1d6, boots: 0x15171c, metal: 0x97a1ae, visor: 0x62e9ff, core: 0x2fd0ff },
    skins: {
      vanguard: { wash: 0.9, fx: [0x1fb4ff, 0xc8f7ff] },
      'vanguard-arctic': { shell: [0xd4d8dc], suit: [0x1c2c4c], trim: [0x7fb4dc], boots: [0x141c2e], metal: [0xaab8c8], visor: [0xff7a1c], core: [0xff8420], wash: 0.85, fx: [0xff7a1a, 0xffe0a8] },
      'vanguard-stealth': { shell: [0x30264a, 1.35], suit: [0x15141b], trim: [0x6a6285, 1.2], boots: [0x111116], metal: [0x5d5a6a], visor: [0xff1c30, 1, 0, 0.75], core: [0xff2038], wash: 0.8, fx: [0xff1f3d, 0xffb0a8] },
    },
  },
  molten: {
    base: { shell: 0xd2460c, suit: 0x3b3532, trim: 0x57504b, boots: 0x25211f, metal: 0x7d7168, visor: 0xffb52e, core: 0xff7a18 },
    skins: {
      molten: { wash: 0.92, fx: [0xff5a0c, 0xffd23c] },
      'molten-soul': { shell: [0x1668b8], suit: [0x39434f], trim: [0x56626f], boots: [0x1c2229], metal: [0x7a8896], visor: [0xa8f4ff, 1, 0, 0.8], core: [0x3cc4ff], wash: 0.92, fx: [0x2a7dff, 0x9af6ff] },
      'molten-venom': { shell: [0x5e9a08], suit: [0x28332a], trim: [0x46543f], boots: [0x171d17], metal: [0x748062], visor: [0xf4ff5a], core: [0xa4f01c], wash: 0.92, fx: [0x74d414, 0xf2ff56] },
    },
  },
  astral: {
    base: { shell: 0x4c33a6, suit: 0x262c5e, trim: 0x7a4cc4, boots: 0x2c1c5a, metal: 0xecb44c, visor: 0xd8f6ff, core: 0x35c6e8 },
    skins: {
      astral: { wash: 1, fx: [0xa24dff, 0x35e6dc] },
      'astral-aurora': { shell: [0x176b79], suit: [0x17414c], trim: [0x93d6bd], boots: [0x1b4d56], metal: [0xccd8e2, 0.85], visor: [0xd2ffe8], core: [0x74ffc0], wash: 1, fx: [0x16dc82, 0x9ce8ff] },
      'astral-solar': { shell: [0x711820], suit: [0x33141a], trim: [0xd4651c], boots: [0x431016], metal: [0xf8d284, 0.9], visor: [0xfff0c4], core: [0xffae42], wash: 1, fx: [0xe01c30, 0xffa02e] },
    },
  },
  drake: {
    base: { shell: 0x1a7843, suit: 0x33271f, trim: 0x7a5226, boots: 0xc9b27e, metal: 0xc07f3c, visor: 0xffa21f, core: 0xff7a1c },
    skins: {
      drake: { wash: 0.8 },
      'drake-ruby': { shell: [0xa30d1d], suit: [0x1d1a1b], trim: [0x3a1a1e], boots: [0x4a4040, 0.8], metal: [0xd6a548, 0.9], visor: [0xff4312], core: [0xff4a16], wash: 0.8 },
      'drake-ivory': { shell: [0xbdb0b0, 1.5, -0.25], suit: [0x2c3644], trim: [0x4b535f], boots: [0x55687c, 0.9], metal: [0xb8c4d0, 0.9], visor: [0x5fe8ff], core: [0x35c4ff], wash: 0.75 },
    },
  },
  kitsune: {
    base: { shell: 0xa92615, suit: 0xa5371a, trim: 0xf4dcae, boots: 0xeae0cc, metal: 0xe0a83e, visor: 0x4fdcff, core: 0x46cfff },
    skins: {
      kitsune: { wash: 0.85, fx: [0x19a8ff, 0xb6f2ff] },
      'kitsune-night': { shell: [0x3d1f80], suit: [0x241c4a], trim: [0x2a3352], boots: [0xc3cbd8], metal: [0xc3ccda], visor: [0xb06bff], core: [0xa45cff], wash: 0.8, fx: [0x7a2bff, 0xe0c4ff] },
      'kitsune-sakura': { shell: [0xdac9d2], suit: [0xd0506f], trim: [0xf6b9b4], boots: [0xe4d8cc], metal: [0xe0a68e], visor: [0xff7fb4], core: [0xff86b8], wash: 0.8, fx: [0xff4f9a, 0xffe0ee] },
    },
  },
  clockwork: {
    base: { shell: 0x1d3f9e, suit: 0xd4d5d1, trim: 0x8a5a2e, boots: 0x1b2036, metal: 0xc9953f, visor: 0x2f6fd8, core: 0xff3a4c },
    skins: {
      clockwork: { wash: 0.92, fx: [0x2148b0, 0xe8b54a] },
      'clockwork-ruby': { shell: [0x8e1426], suit: [0xdccfb4], trim: [0x7a4a26], boots: [0x2a1216], metal: [0xe0b050, 0.9], visor: [0x2f9a68], core: [0xffb03a], wash: 0.92, fx: [0x9c1c2c, 0xf0c05a] },
      'clockwork-onyx': { shell: [0xb0637a], suit: [0x1c1d24, 0.8], trim: [0x6e4038], boots: [0x34202c], metal: [0xe0a088, 0.9], visor: [0xffd0a0], core: [0xff7a9c], wash: 0.92, fx: [0xc98a5a, 0xf0b878] },
    },
  },
  patches: {
    base: { shell: 0x2c7a69, suit: 0xb9803f, trim: 0xa06a30, boots: 0x5a3620, metal: 0xdcc49a, visor: 0x17110d, core: 0xf2a01c },
    skins: {
      patches: { wash: 0.92, fx: [0xf2a01c, 0xffe08a] },
      'patches-panda': { shell: [0x55853f], suit: [0xd2cdc2], trim: [0x24232a], metal: [0xd9d2c0], core: [0xa6e03a], wash: 0.92, fx: [0x9ce03a, 0xeaffb0] },
      'patches-bubblegum': { shell: [0x5d4fb0], suit: [0xe38bb4], trim: [0xd0699c], metal: [0xf0d3dc], visor: [0x3a1430], core: [0xff62b8], wash: 0.92, fx: [0xff62b8, 0xffd0ec] },
    },
  },
};

/** The plain colour of each part, for drawing a courier flat. */
export function swatches(id) {
  const { base, skins } = PALETTES[outfitOf(id)];
  return Object.fromEntries(Object.keys(base).map((part) => [part, skins[id][part]?.[0] ?? base[part]]));
}
