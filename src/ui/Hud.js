import { CROSSHAIRS, reticle, lockMarker, speedSweep, flowSweep, keycap } from './art.js';
import { CONTROLS } from './layout.js';
import { timeParts, formatDelta, formatGap, formatScore, MEDALS, medalName, speedUnit } from './format.js';

const SOFT_CAP = 75;
const SPEED_MAX = 95;
const MAX_TOASTS = 3;
const POP_MS = 1900;  // how long the time at a ring stands where the live gap does otherwise

export const calm = matchMedia('(prefers-reduced-motion: reduce)');

// The HUD runs at display rate, so every write goes through one of these.
export const onChange = (apply) => {
  let last;
  return (value) => {
    if (value !== last) {
      last = value;
      apply(value);
    }
  };
};

// Uncovers a shape from the left with two opposing transforms, so nothing is repainted.
const reveal = (outer) => {
  const inner = outer.firstElementChild;
  return onChange((permille) => {
    const off = 100 - permille / 10;
    outer.style.transform = `translate3d(${-off}%,0,0)`;
    inner.style.transform = `translate3d(${off}%,0,0)`;
  });
};

const readout = (id) => `data-control="${id}" style="--cw:${CONTROLS[id].width}px;--ch:${CONTROLS[id].height}px"`;

// Hooks may arrive as booleans or as { active } objects.
const isActive = (hook) => (hook && typeof hook === 'object' ? Boolean(hook.active) : Boolean(hook));

export class Hud {
  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'screen hud';
    this.el.setAttribute('aria-hidden', 'true');
    this.el.innerHTML = `
      <div class="hud-shade"></div>
      <div class="edge edge-threat"></div>
      <div class="edge edge-warm"></div>
      <div class="hud-top">
        <div class="along"><div class="way-line"><i class="way-done"></i></div><div class="way-gates"></div><i class="spot is-ghost"><b></b></i><i class="spot is-me"><b></b></i></div>
        <div class="threat"><span class="threat-label">Storm</span><div class="threat-bar"><i></i></div><b></b></div>
        <div class="clock"><span class="clock-main"></span><span class="clock-frac"></span></div>
        <div class="under"><span class="best"></span><span class="delta"></span><span class="gap"></span></div>
      </div>
      <div class="reticle">${reticle()}<div class="charges"></div></div>
      <div class="lock">${lockMarker()}<span class="lock-range"></span></div>
      <div class="flow" ${readout('flow')}>
        <div class="flow-label">Flow</div>
        <div class="sweep">
          ${flowSweep('sweep-back')}
          <div class="cover"><div>${flowSweep('sweep-fill')}</div></div>
        </div>
      </div>
      <div class="speed" ${readout('speed')}>
        <div class="speed-read"><span class="speed-num"></span><span class="speed-unit"></span></div>
        <div class="sweep">
          ${speedSweep('sweep-back')}
          <div class="cover"><div>${speedSweep('sweep-fill')}</div></div>
          <span class="speed-mark"><i></i><b></b></span>
        </div>
      </div>
      <div class="toasts"></div>
      <div class="hint"></div>`;

    const $ = (selector) => this.el.querySelector(selector);
    this.$delta = $('.delta');
    this.$best = $('.best');
    this.$gates = $('.way-gates');
    this.$gap = $('.gap');
    this.$charges = $('.charges');
    this.$toasts = $('.toasts');
    this.$hint = $('.hint');
    this.$pulse = $('.lock-pulse');
    const lock = $('.lock');
    const text = (selector) => {
      const node = $(selector);
      return onChange((value) => { node.textContent = value; });
    };
    const opacity = (selector) => {
      const node = $(selector);
      return onChange((percent) => { node.style.opacity = percent / 100; });
    };
    const toggle = (node, name) => onChange((on) => node.classList.toggle(name, on));

    this.set = {
      main: text('.clock-main'),
      frac: text('.clock-frac'),
      best: onChange((value) => { this.$best.textContent = value; }),
      speedText: text('.speed-num'),
      range: text('.lock-range'),
      speed: reveal($('.speed .cover')),
      flow: reveal($('.flow .cover')),
      threat: onChange((permille) => { $('.threat-bar i').style.transform = `scaleX(${permille / 1000})`; }),
      threatNear: toggle($('.threat'), 'near'),
      over: toggle($('.speed'), 'overdrive'),
      flowHigh: toggle($('.flow'), 'high'),
      left: toggle($('.reticle'), 'shut-left'),
      right: toggle($('.reticle'), 'shut-right'),
      warm: opacity('.edge-warm'),
      dark: opacity('.edge-threat'),
      // The last ring is the finish, which has a flag of its own.
      rings: onChange((rings) => {
        this.$gates.innerHTML = (rings ?? []).slice(0, -1).map((at) => `<i style="left:${(at * 100).toFixed(2)}%"></i>`).join('');
        this.set.gate(-1);
      }),
      along: onChange((permille) => {
        $('.way-done').style.transform = `scaleX(${permille / 1000})`;
        $('.spot.is-me').style.transform = `translate3d(${permille / 10}%,0,0)`;
      }),
      ghost: onChange((permille) => {
        $('.spot.is-ghost').hidden = permille === null;
        if (permille !== null) $('.spot.is-ghost').style.transform = `translate3d(${permille / 10}%,0,0)`;
      }),
      live: toggle($('.under'), 'is-live'),
      gap: onChange((value) => { this.$gap.textContent = value; }),
      tone: onChange((tone) => this.#tone(tone)),
      gate: onChange((index) => {
        [...this.$gates.children].forEach((tick, i) => {
          tick.className = i < index ? 'done' : i === index ? 'next' : '';
        });
      }),
      maxCharges: onChange((max) => {
        this.$charges.innerHTML = '<i></i>'.repeat(max);
        this.set.charges(-1);
      }),
      charges: onChange((count) => {
        [...this.$charges.children].forEach((pip, i) => pip.classList.toggle('on', i < count));
      }),
      lockOn: toggle(lock, 'on'),
      lockSync: toggle(lock, 'sync'),
      lockSide: onChange((side) => { lock.dataset.side = side; }),
      lockColour: onChange((colour) => { lock.style.setProperty('--rival', colour); }),
      lockAt: onChange((transform) => { lock.style.transform = transform; }),
    };
    this.configure({});
    this.start({ endless: false });
  }

  // Takes the settings. How big all of it is stands in the stylesheet, as --hud.
  configure({ crosshair, speedUnit: unit }) {
    this.unit = speedUnit(unit);
    this.el.querySelector('.reticle').dataset.style = CROSSHAIRS[crosshair] ? crosshair : 'arcs';
    this.el.querySelector('.speed-unit').textContent = this.unit.name;
    this.el.querySelector('.speed-mark b').textContent = this.unit.of(SOFT_CAP);
    this.speedClock = 1;
  }

  get score() {
    return formatScore(this.course, this.course.endless ? this.distance : this.time);
  }

  start(course) {
    this.course = course;
    this.el.classList.toggle('endless', Boolean(course.endless));
    this.#reset();
  }

  #reset() {
    this.time = 0;
    this.distance = 0;
    this.charges = 0;
    this.burst = 0;
    this.speedClock = 1;
    this.pop = 0;
    this.set.live(false);
    this.lock = { on: false, side: null, sync: false, x: 0, y: 0, distance: 0, dx: 0, dy: 0, snap: 0 };
    this.$delta.textContent = '';
    this.$delta.className = 'delta';
    this.$best.classList.remove('gone');
    this.$delta.getAnimations().forEach((a) => a.cancel());
    this.$toasts.textContent = '';
  }

  update(dt, hud) {
    const { set } = this;
    if (hud.time < this.time - 0.05) this.#reset();
    this.time = hud.time;
    this.distance = hud.distance;

    // The bar is live. The number settles to 12 readings a second so it can be read. On Low the clock keeps
    // the same beat, because new text makes the browser lay out and paint the page again.
    this.speedClock += dt;
    const beat = this.speedClock > 0.08, clock = beat || !hud.light;
    if (beat) {
      this.speedClock = 0;
      set.speedText(this.unit.of(hud.speed));
    }

    if (this.course.endless) {
      if (clock) set.main(Math.floor(hud.distance).toLocaleString('en-US'));
      set.frac(' m');
      const threat = hud.threat || 0;
      set.threat(Math.round(threat * 1000));
      set.threatNear(threat > 0.7);
      set.dark(Math.round(Math.max(0, threat - 0.35) / 0.65 * 100));
    } else {
      if (clock) {
        const [main, frac] = timeParts(hud.time);
        set.main(main);
        set.frac(frac);
      }
      if (hud.guide) this.#guide(dt, hud, beat, clock);
      set.dark(0);
    }
    const passed = this.course.endless && hud.best && hud.distance > hud.best;
    set.best(passed ? 'New best' : hud.best ? `Best ${formatScore(this.course, hud.best)}` : '');

    set.speed(Math.round(Math.min(1, hud.speed / SPEED_MAX) * 1000));
    set.over(hud.speed > SOFT_CAP);

    set.flow(Math.round(Math.min(1, hud.flow) * 1000));
    set.flowHigh(hud.flow > 0.7);
    set.maxCharges(hud.maxCharges || 0);
    set.charges(hud.charges || 0);
    if (hud.charges < this.charges) this.burst = 1;
    this.charges = hud.charges || 0;
    this.burst *= Math.exp(-dt * 3.2);
    const warmth = Math.max(calm.matches ? 0 : this.burst, Math.max(0, hud.flow - 0.7) * 1.3) * (1 - (this.course.endless ? hud.threat : 0));
    set.warm(Math.round(warmth * 50) * 2);

    set.left(isActive(hud.left));
    set.right(isActive(hud.right));
    this.#track(dt, hud.target, clock);
  }

  // Where you and your best run are on the course, and how you stand against what you fly for.
  #guide(dt, { guide, gate = 0 }, beat, clock) {
    const { set } = this;
    set.rings(guide.rings);
    set.gate(gate);
    if (clock) {
      set.along(Math.round(Math.min(1, guide.along) * 1000));
      set.ghost(guide.ghost === null ? null : Math.round(Math.min(1, guide.ghost) * 1000));
    }
    this.pop = Math.max(0, this.pop - dt * 1000);
    if (!beat) return;
    const { gap, medal } = guide, name = medal && medalName(medal);
    if (gap !== null) {
      set.gap(name ? `${name} ${formatGap(gap)}` : formatGap(gap));
      set.tone(Math.abs(gap) < 0.05 ? '' : gap < 0 ? 'ahead' : 'behind');
    } else if (name) {
      set.gap(`${name} pace`);
      set.tone(`tier-${medal}`);
    }
    set.live(!this.pop && (gap !== null || Boolean(name)));
  }

  // A better medal within reach is worth a glance.
  #tone(tone) {
    const was = MEDALS.indexOf(this.$gap.className.slice(9)), now = MEDALS.indexOf(tone.slice(5));
    this.$gap.className = `gap ${tone}`;
    if (now > was && was >= 0 && !calm.matches) this.$gap.animate([{ transform: 'scale(1.5)' }, { transform: 'scale(.96)', offset: 0.5 }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.1,.8,.2,1)' });
  }

  #track(dt, target, clock) {
    const { lock, set } = this;
    const on = Boolean(target?.locked);
    if (on) {
      const jump = Math.hypot(target.x - lock.x, target.y - lock.y);
      const other = !lock.on || target.side !== lock.side || jump > 240
        || (jump > 50 && Math.abs(target.distance - lock.distance) > 2);
      if (other) {
        // Slide in from the last target when there was one, then land with a snap.
        lock.dx = lock.on ? lock.dx + lock.x - target.x : 0;
        lock.dy = lock.on ? lock.dy + lock.y - target.y : 0;
        lock.snap = calm.matches ? 0 : 1;
      }
      const ease = Math.exp(-dt * 24);
      lock.dx *= ease;
      lock.dy *= ease;
      lock.snap *= Math.exp(-dt * 16);
      lock.x = target.x;
      lock.y = target.y;
      lock.distance = target.distance;
      const x = (target.x + lock.dx).toFixed(1);
      const y = (target.y + lock.dy).toFixed(1);
      set.lockAt(`translate3d(${x}px,${y}px,0) scale(${(1 + lock.snap * 0.9).toFixed(3)})`);
      if (clock || other) set.range(target.rival ? `Hook ${target.rival}` : `${Math.round(target.distance)} m`);
      set.lockSide(target.rival ? 'rival' : target.side || 'none');
      if (target.rival) set.lockColour(target.colour);
      set.lockSync(Boolean(target.sync));
      if (target.sync && (other || !lock.sync)) this.#flourish();
      lock.side = target.side;
      lock.sync = Boolean(target.sync);
    }
    lock.on = on;
    set.lockOn(on);
  }

  #flourish() {
    if (calm.matches) return;
    this.$pulse.animate(
      [{ transform: 'rotate(45deg) scale(.7)', opacity: 1 }, { transform: 'rotate(45deg) scale(1.9)', opacity: 0 }],
      { duration: 420, easing: 'cubic-bezier(.1,.7,.2,1)' },
    );
  }

  split({ delta, index, total }) {
    const compared = delta !== null && delta !== undefined;
    this.$delta.textContent = compared ? formatDelta(delta) : `Gate ${index} of ${total}`;
    this.$delta.className = `delta ${compared ? (delta <= 0 ? 'ahead' : 'behind') : ''}`;
    this.$best.classList.add('gone');
    this.$delta.getAnimations().forEach((a) => a.cancel());
    this.pop = POP_MS;
    this.set.live(false);
    if (calm.matches) return;
    const big = 'translateY(.2em) scale(1.65)';
    this.$delta.animate([
      { transform: 'translateY(-.7em) scale(1.65)', opacity: 0 },
      { transform: big, opacity: 1, offset: 0.1, easing: 'linear' },
      { transform: big, opacity: 1, offset: 0.8, easing: 'cubic-bezier(.4,0,.2,1)' },
      { transform: 'none', opacity: 1 },
    ], { duration: POP_MS, easing: 'cubic-bezier(.1,.8,.2,1)' });
  }

  toast(text, tone = 'info') {
    const newest = this.$toasts.lastElementChild;
    if (newest && newest.dataset.text === text) {
      const count = Number(newest.dataset.count) + 1;
      newest.dataset.count = count;
      newest.querySelector('b').textContent = `\u00d7${count}`;
      this.#life(newest);
      return;
    }
    const node = document.createElement('div');
    node.className = `toast tone-${tone}`;
    node.dataset.text = text;
    node.dataset.count = 1;
    node.innerHTML = '<i></i><span></span><b></b>';
    node.children[1].textContent = text;
    this.$toasts.append(node);
    if (this.$toasts.children.length > MAX_TOASTS) this.$toasts.firstElementChild.remove();
    this.#life(node);
  }

  #life(node) {
    node.getAnimations().forEach((a) => a.cancel());
    const slide = calm.matches ? 'none' : 'translateX(-1.2em)';
    const rise = calm.matches ? 'none' : 'translateY(-.6em)';
    const life = node.animate([
      { transform: slide, opacity: 0 },
      { transform: 'none', opacity: 1, offset: 0.09, easing: 'linear' },
      { transform: 'none', opacity: 1, offset: 0.8, easing: 'ease-in' },
      { transform: rise, opacity: 0 },
    ], { duration: 1700, easing: 'cubic-bezier(.1,.8,.2,1)' });
    life.onfinish = () => node.remove();
  }

  hint(html) {
    if (html) this.$hint.innerHTML = `<p>${html.replace(/<kbd>(.*?)<\/kbd>/gi, (_, label) => keycap(label, true))}</p>`;
    this.$hint.classList.toggle('on', Boolean(html));
  }
}
