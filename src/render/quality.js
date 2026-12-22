export const TIERS = ['ultra', 'high', 'medium', 'low', 'ultraLow'];
export const tierName = (tier) => tier === 'ultraLow' ? 'Ultra Low' : tier[0].toUpperCase() + tier.slice(1);
export const OPTIONS = {
  scale: 'Render scale', shadows: 'Shadows', clouds: 'Clouds', foliage: 'Grass and trees',
  distance: 'View distance', effects: 'Effects', blur: 'Motion blur',
};

const presets = {
  ultra: {
    scale: { scale: 1, pixelRatio: 2, samples: 4 },
    shadows: { shadow: 4096, radius: 176, interval: 1 },
    clouds: { cloud: 0.67, steps: 80 },
    foliage: { grass: 1.4, blades: 265, trees: 950 },
    distance: { distance: 2100, endless: 1500, vistas: Infinity, lod: Infinity },
    effects: { ao: 24, shafts: 60, particles: 1, bloom: 6, detail: 1 },
    blur: { blur: 1, taps: 13 },
  },
  high: {
    scale: { scale: 1, pixelRatio: 1.5, samples: 4 },
    shadows: { shadow: 3072, radius: 150, interval: 2 },
    clouds: { cloud: 0.5, steps: 56 },
    foliage: { grass: 1, blades: 200, trees: 700 },
    distance: { distance: 1500, endless: 950, vistas: Infinity, lod: Infinity },
    effects: { ao: 12, shafts: 36, particles: 1, bloom: 6, detail: 0 },
    blur: { blur: 1, taps: 9 },
  },
  medium: {
    scale: { scale: 0.85, pixelRatio: 1, samples: 0 },
    shadows: { shadow: 2048, radius: 115, interval: 2 },
    clouds: { cloud: 0.42, steps: 40 },
    foliage: { grass: 0.5, blades: 155, trees: 400 },
    distance: { distance: 980, endless: 800, vistas: 980, lod: 210 },
    effects: { ao: 0, shafts: 24, particles: 0.52, bloom: 5, detail: 0 },
    blur: { blur: 0.55, taps: 5 },
  },
  low: {
    scale: { scale: 0.65, pixelRatio: 1, samples: 0, maxHeight: 702, minHeight: 480 },
    shadows: { shadow: 0, radius: 42, interval: 3 },
    clouds: { cloud: 0.34, steps: 28 },
    foliage: { grass: 0.13, blades: 95, trees: 195 },
    distance: { distance: 500, endless: 500, vistas: 440, lod: 65 },
    effects: { ao: 0, shafts: 0, particles: 0.17, bloom: 2, detail: 0 },
    blur: { blur: 0, taps: 1 },
  },
  ultraLow: {
    scale: { scale: 1, pixelRatio: 1, samples: 0, maxHeight: 480, minHeight: 360 },
    shadows: { shadow: 0, radius: 30, interval: 3 },
    clouds: { cloud: 0.25, steps: 16 },
    foliage: { grass: 0.055, blades: 0, trees: 145 },
    distance: { distance: 385, endless: 385, vistas: 0, lod: 26 },
    effects: { ao: 0, shafts: 0, particles: 0.045, bloom: 1, detail: 0 },
    blur: { blur: 0, taps: 1 },
  },
};

export function choices(settings) {
  const base = TIERS.includes(settings.quality) ? settings.quality : settings.autoPreset;
  const result = {};
  for (const key of Object.keys(OPTIONS)) {
    const tier = settings.quality === 'custom' ? settings.graphics?.[key] : base;
    result[key] = TIERS.includes(tier) ? tier : 'high';
  }
  return result;
}

export function changeSetting(settings, key, value) {
  if (Object.hasOwn(OPTIONS, key)) {
    return { ...settings, quality: 'custom', graphics: { ...choices(settings), [key]: value } };
  }
  if (key === 'quality' && value === 'custom' && !settings.graphics) {
    return { ...settings, quality: 'custom', graphics: choices(settings) };
  }
  return { ...settings, [key]: value };
}

export function resolveQuality(settings) {
  const q = { maxHeight: 0, minHeight: 0 };
  for (const [key, tier] of Object.entries(choices(settings))) Object.assign(q, presets[tier][key]);
  q.light = q.particles <= 0.17 && q.steps <= 28 && q.shadow <= 1024 && !q.blur;
  q.flat = q.particles < 0.1;
  return q;
}
