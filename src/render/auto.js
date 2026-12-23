import { TIERS } from './quality.js';

export const softwareRenderer = gpu => /swiftshader|llvmpipe|software|basic render|lavapipe/i.test(gpu);

export function startingPreset(gpu, ms, saved, handheld = false) {
  if (TIERS.includes(saved)) return saved;
  if (softwareRenderer(gpu)) return 'ultraLow';
  // A strong card can still have one slow frame while loading, so its name outranks the clock.
  if (/RTX [3-9]\d[6-9]0|RX [6-9][7-9]\d0/i.test(gpu)) return ms < 7 ? 'ultra' : 'high';
  if (/RTX|GTX 10[78]0|RX [5-9]\d{3}|arc a[57]/i.test(gpu)) return 'high';
  if (ms > 56) return 'ultraLow';
  if (/adreno|mali|iris|\b(?:u?hd|vega) graphics|radeon(?:\(tm\))? (?:graphics|\d{3,4}m\b)|intel/i.test(gpu)) return 'low';
  return ms < 11 && !handheld ? 'high' : ms < 24 ? 'medium' : 'low';
}

export class AutoQuality {
  // A handheld that is fast on its first preset is still far too slow for the next one, so it stays where it is.
  constructor(tier, hz, scale = 1, handheld = false) {
    this.tier = tier;
    this.scale = scale;
    this.target = 1000 / Math.min(120, Math.max(60, hz));
    this.canRaise = scale === 1 && !handheld;
    this.reset();
  }

  reset() {
    this.samples = [];
    this.slow = this.fast = this.severe = this.spent = 0;
    this.probe = null;
    this.settle = 24;
  }

  // Three slow windows start a resolution probe. Two unplayable ones skip it and drop a preset.
  // Resize stalls and isolated spikes are ignored. `limit` is the player's own frame time cap.
  sample(ms, limit = 0) {
    const late = Math.max(18.5, limit * 1.12);
    if (ms <= 0 || ms > 1000 || this.floor) return;
    if (this.settle > 0) { this.settle--; return; }
    const samples = this.samples;
    samples.push(ms);
    this.spent += ms;
    if (samples.length < 60 && this.spent < 2000) return;
    samples.sort((a, b) => a - b);
    const median = samples[samples.length >> 1], steady = samples[Math.floor(samples.length * 0.9)];
    samples.length = this.spent = 0;
    const index = TIERS.indexOf(this.tier);
    if (this.probe) {
      const { before, scale } = this.probe;
      this.reset();
      if (median < before * 0.88) this.scale = scale;
      else if (median > late && index < TIERS.length - 1) {
        this.tier = TIERS[index + 1];
        this.scale = 1;
      } else if (index === TIERS.length - 1) this.floor = true;
      return { tier: this.tier, scale: this.scale };
    }
    this.severe = median > late * 2.1 ? this.severe + 1 : 0;
    if (this.severe >= 2 && index < TIERS.length - 1) {
      this.canRaise = false;
      this.reset();
      this.tier = TIERS[index + 1];
      this.scale = 1;
      return { tier: this.tier, scale: 1 };
    }
    this.slow = median > late ? this.slow + 1 : 0;
    this.fast = steady <= this.target * 1.05 && median < 11 ? this.fast + 1 : 0;
    if (this.slow >= 3) {
      this.canRaise = false;
      this.reset();
      if (this.scale <= 0.72) {
        if (index === TIERS.length - 1) return;
        this.tier = TIERS[index + 1];
        this.scale = 1;
        return { tier: this.tier, scale: 1 };
      }
      const scale = this.scale === 1 ? 0.84 : 0.72;
      this.probe = { before: median, scale };
      return { scale };
    }
    if (this.canRaise && this.fast >= 16 && index > 0) {
      this.canRaise = false;
      this.reset();
      this.tier = TIERS[index - 1];
      return { tier: this.tier, scale: 1, later: true };
    }
  }
}
