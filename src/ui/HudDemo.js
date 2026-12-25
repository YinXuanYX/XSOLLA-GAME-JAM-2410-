import { Hud } from './Hud.js';

const RINGS = [0.07, 0.17, 0.27, 0.37, 0.47, 0.58, 0.68, 0.79, 0.89, 1];

// The HUD in the middle of a run that never ends, to see what a setting does.
export class HudDemo {
  constructor() {
    this.hud = new Hud();
    this.el = document.createElement('div');
    this.el.append(this.hud.el);
    this.hud.start({ id: 1, medals: {} });
  }

  // Which map is behind it. The endless one looks different every time, so it has no picture.
  over(id) { this.el.parentNode.style.background = `url(${import.meta.env.BASE_URL}maps/${id === 4 ? 1 : id}.webp) center / cover`; }

  show(scale, settings) {
    const { hud } = this, { liveGap } = settings, against = liveGap === 'medal';
    this.el.style.cssText = `--scale:${scale};transform:scale(${scale})`;
    hud.configure(settings);
    hud.start(hud.course);
    hud.update(0.1, {
      time: 23.48, speed: 78, flow: 0.8, charges: 2, maxCharges: 3, gate: 5, distance: 0, best: 45.32, left: true, right: false,
      guide: { rings: RINGS, along: 0.52, ghost: 0.49, gap: liveGap === 'off' ? null : against ? 0.8 : -0.4, medal: against ? 'gold' : null },
      target: { locked: false },
    });
  }
}
