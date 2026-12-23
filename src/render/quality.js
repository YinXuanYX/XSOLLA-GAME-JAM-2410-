export const TIERS = ['ultra', 'high', 'medium', 'low', 'ultraLow'];
export const tierName = (tier) => tier === 'ultraLow' ? 'Ultra Low' : tier[0].toUpperCase() + tier.slice(1);
export const OPTIONS = {
  scale: 'Render scale', shadows: 'Shadows', clouds: 'Clouds', foliage: 'Grass and trees',
  distance: 'View distance', effects: 'Effects', blur: 'Motion blur',
};

const presets = {
  ultra: {
    scale: { scale: 1, pixelRatio: 2, samples: 4, lines: 1080 },
    shadows: { shadow: 4096, radius: 176, interval: 1 },
    clouds: { cloud: 0.67, steps: 80 },
    foliage: { grass: 1.4, blades: 265, trees: 950, groves: 1.4 },
    distance: { distance: 2100, endless: 1500, vistas: Infinity, lod: Infinity },
    effects: { ao: 24, shafts: 60, particles: 1, bloom: 6, detail: 1 },
    blur: { blur: 1, taps: 13 },
  },
  high: {
    scale: { scale: 1, pixelRatio: 1.5, samples: 4, lines: 760 },
    shadows: { shadow: 3072, radius: 150, interval: 2 },
    clouds: { cloud: 0.5, steps: 56 },
    foliage: { grass: 1, blades: 200, trees: 700, groves: 1 },
    distance: { distance: 1500, endless: 950, vistas: Infinity, lod: Infinity },
    effects: { ao: 12, shafts: 36, particles: 1, bloom: 6, detail: 0 },
    blur: { blur: 1, taps: 9 },
  },
  medium: {
    scale: { scale: 0.85, pixelRatio: 1, samples: 0, lines: 640 },
    shadows: { shadow: 2048, radius: 115, interval: 2 },
    clouds: { cloud: 0.42, steps: 40 },
    foliage: { grass: 0.5, blades: 155, trees: 400, groves: 0.6 },
    distance: { distance: 980, endless: 800, vistas: 980, lod: 210 },
    effects: { ao: 0, shafts: 24, particles: 0.52, bloom: 5, detail: 0 },
    blur: { blur: 0.55, taps: 5 },
  },
  low: {
    scale: { scale: 0.65, pixelRatio: 1, samples: 0, maxHeight: 702, minHeight: 480, lines: 540 },
    shadows: { shadow: 0, radius: 42, interval: 3 },
    clouds: { cloud: 0.34, steps: 28 },
    foliage: { grass: 0.13, blades: 95, trees: 230, groves: 0.4 },
    distance: { distance: 500, endless: 500, vistas: 440, lod: 65 },
    effects: { ao: 0, shafts: 0, particles: 0.17, bloom: 2, detail: 0 },
    blur: { blur: 0, taps: 1 },
  },
  ultraLow: {
    scale: { scale: 1, pixelRatio: 1, samples: 0, maxHeight: 480, minHeight: 360, lines: 400 },
    shadows: { shadow: 0, radius: 30, interval: 3 },
    clouds: { cloud: 0.25, steps: 16 },
    foliage: { grass: 0.055, blades: 0, trees: 145, groves: 0.15 },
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

// Internal picture size for a window in CSS pixels. Presets scale CSS pixels, which leaves a dense
// phone screen with very few lines, so there `lines` sets the least the short side may have.
export function renderSize(q, width, height, dpr = 1, dynamic = 1) {
  const short = Math.min(width, height), long = Math.max(width, height);
  const capped = Math.min(dpr, q.pixelRatio);
  const usual = Math.min(capped * q.scale, (q.maxHeight || Infinity) / height);
  const base = dpr > 1 ? Math.max(usual, Math.min(dpr, q.lines / short)) : usual;
  const least = base > usual ? 0 : q.minHeight / height;
  const scale = Math.max(Math.min(base, Math.max(base * dynamic, least)), 320 / long, 180 / short);
  return { w: Math.round(width * scale), h: Math.round(height * scale), pixelRatio: q.light ? scale : Math.max(capped, scale) };
}
