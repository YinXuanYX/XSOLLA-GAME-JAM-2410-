import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import './ui.css';
import { Hud } from './Hud.js';
import { Settings } from './Settings.js';
import { logo, medal, keycap, slidersIcon, cloudBank } from './art.js';
import { formatTime, formatScore, formatMetres, formatDelta, medalName, MEDALS, escapeHtml } from './format.js';

const CONTROLS = [
  [['LMB'], 'Left hook'],
  [['RMB'], 'Right hook'],
  [['W', 'A', 'S', 'D'], 'Steer'],
  [['Space'], 'Burst'],
  [['R'], 'Restart'],
  [['Esc'], 'Pause'],
];

const legend = () => `<ul class="legend">${CONTROLS
  .map(([keys, label]) => `<li><span class="keys">${keys.map(keycap).join('')}</span>${label}</li>`).join('')}</ul>`;

// Keys still held from flight must not press a button on the results screen.
const RESULTS_GUARD_MS = 450;
const WIPE_MS = 250;

const calm = matchMedia('(prefers-reduced-motion: reduce)');

function nextMedal(course, record) {
  const start = MEDALS.indexOf(record?.medal) + 1;
  const name = MEDALS[start];
  return name && course.medals ? { name, time: course.medals[name] } : null;
}

export class UI {
  #screen = null;
  #menuView = 'title';
  #readyAt = 0;
  #current = null;
  #opener = null;
  #courseId = null;
  #veil = { on: false, animation: null };

  constructor(handlers) {
    this.handlers = handlers;
    this.course = null;
    this.hud = new Hud();
    this.settings = new Settings({
      onChange: (values) => handlers.onSettings?.(values),
      onClose: () => { handlers.onSelect?.(); this.#closeSettings(); },
    });

    this.root = document.createElement('div');
    this.root.className = 'ah-ui';
    this.root.innerHTML = `
      <section class="screen menu" data-view="title">
        <div class="scrim scrim-top"></div><div class="scrim scrim-menu"></div><div class="scrim scrim-title"></div>
        <h1 class="logo">${logo()}</h1>
        <button class="link start" data-act="courses">${keycap('Enter')}<span>Choose a course</span></button>
        <button class="link to-settings" data-act="settings">${slidersIcon()}<span>Settings</span></button>
        <nav class="courses" aria-label="Courses"></nav>
        <div class="foot">${legend()}<span class="go">${keycap('Enter')}Fly</span></div>
      </section>
      <section class="screen pause">
        <div class="scrim scrim-side"></div>
        <div class="pause-in">
          <h2>Paused</h2>
          <p class="pause-run"></p>
          <nav class="list" aria-label="Pause menu">
            <button class="entry" data-act="resume">Resume</button>
            <button class="entry" data-act="restart">Restart</button>
            <button class="entry" data-act="settings">Settings</button>
            <button class="entry" data-act="to-courses">Course select</button>
            <button class="entry" data-act="to-title">Quit to title</button>
          </nav>
        </div>
        <div class="foot">${legend()}</div>
      </section>
      <section class="screen results"></section>
      <div class="veil">${cloudBank()}</div>`;
    this.root.prepend(this.hud.el);
    this.root.querySelector('.veil').before(this.settings.el);
    this.$ = (selector) => this.root.querySelector(selector);
    document.body.append(this.root);

    this.root.addEventListener('click', (e) => {
      const button = e.target.closest('[data-act]');
      if (button && !this.settings.el.contains(button)) this.#act(button);
    });
    this.root.addEventListener('pointermove', (e) => {
      const item = e.target.closest('button, label.row');
      if (!item) return;
      const target = item.matches('label') ? item.querySelector('input') : item;
      if (this.#items().includes(target)) this.#focus(target);
    });
    this.root.addEventListener('focusin', (e) => {
      if (this.#items().includes(e.target)) this.#focus(e.target);
    });
    window.addEventListener('pointerdown', (e) => {
      if (this.#screen === 'menu' && this.#menuView === 'title' && !this.#sheetOpen && !e.target.closest?.('button')) {
        this.handlers.onSelect?.();
        this.#showCourses();
      }
    });
    window.addEventListener('keydown', (e) => this.#key(e), true);
  }

  showMenu({ courses, records = {}, settings }) {
    this.courses = courses;
    if (settings) this.settings.load(settings);
    this.$('.courses').innerHTML = courses.map((course) => {
      const record = records[course.id];
      const next = nextMedal(course, record);
      const best = record?.best ? `<b>${formatScore(course, record.best)}</b>` : course.endless ? 'No run yet' : 'No time yet';
      return `<button class="course" data-act="start" data-id="${course.id}">
        <span class="course-rule"></span>
        <span class="course-top"><span class="course-id">${course.id}</span>${medal(record?.medal)}</span>
        <span class="course-name">${escapeHtml(course.name)}</span>
        <span class="course-line">${escapeHtml(course.tagline)}</span>
        <span class="course-best"><span>${best}</span>${next
          ? `<span class="course-next">${medalName(next.name)} ${formatScore(course, next.time)}</span>` : ''}</span>
      </button>`;
    }).join('');
    if (!courses.some((c) => c.id === this.#courseId)) {
      this.#courseId = (courses.find((c) => !records[c.id]) || courses[0]).id;
    }
    this.root.dataset.biome = '';
    this.#go('menu');
    if (this.#menuView === 'title') this.#showTitle();
    else this.#showCourses();
  }

  showGame(course) {
    const resumed = this.#screen === 'pause' && this.course?.id === course.id;
    this.course = course;
    this.#courseId = course.id;
    this.root.dataset.biome = course.biome;
    if (!resumed) this.hud.start(course);
    document.activeElement?.blur?.();
    this.#go('game');
  }

  showPause() {
    this.#go('pause');
    this.$('.pause-run').innerHTML = this.course
      ? `${escapeHtml(this.course.name)}<b>${this.hud.score}</b>` : '';
    this.#focus(this.$('[data-act="resume"]'), true);
  }

  showResults(result) {
    this.course = result.course;
    this.#courseId = result.course.id;
    this.result = result;
    this.root.dataset.biome = result.course.biome;
    this.$('.results').innerHTML = resultsHtml(result);
    this.hud.hint(null);
    this.#go('results', RESULTS_GUARD_MS);
    this.#focus(this.$('.actions button'), true);
  }

  update(dt, hud) {
    if (this.#screen === 'game') this.hud.update(dt, hud);
  }

  split(info) { this.hud.split(info); }

  toast(text, tone) { this.hud.toast(text, tone); }

  hint(text) { this.hud.hint(text); }

  // Resolves when the wipe has fully covered, or fully cleared.
  veil(on) {
    const state = this.#veil;
    if (on === state.on) return state.animation?.finished ?? Promise.resolve();
    state.on = on;
    const frames = calm.matches
      ? [{ transform: 'none', opacity: on ? 0 : 1 }, { transform: 'none', opacity: on ? 1 : 0 }]
      : on
        ? [{ transform: 'translate3d(-76%,0,0)' }, { transform: 'none' }]
        : [{ transform: 'none' }, { transform: 'translate3d(76%,0,0)' }];
    state.animation = this.$('.veil').animate(frames, {
      duration: WIPE_MS,
      fill: 'both',
      easing: on ? 'cubic-bezier(.3,.5,.4,1)' : 'cubic-bezier(.6,0,.7,.5)',
    });
    return state.animation.finished;
  }

  get #sheetOpen() { return this.root.classList.contains('sheet-open'); }

  #go(screen, guard = 0) {
    this.#closeSettings(false);
    this.#screen = screen;
    // A key press that caused this call must not also act on the new screen.
    this.#readyAt = performance.now() + guard;
    this.#setCurrent(null);
    this.root.dataset.screen = screen;
    for (const [name, selector] of [['menu', '.menu'], ['game', '.hud'], ['pause', '.pause'], ['results', '.results']]) {
      const node = this.$(selector);
      node.classList.toggle('on', name === screen);
      node.inert = name !== screen;
    }
  }

  #showTitle() {
    this.#menuView = 'title';
    this.$('.menu').dataset.view = 'title';
    this.#focus(this.$('.start'), true);
  }

  #showCourses() {
    this.#menuView = 'courses';
    this.$('.menu').dataset.view = 'courses';
    this.#focus(this.$(`.course[data-id="${this.#courseId}"]`), true);
  }

  #openSettings() {
    this.#opener = this.#current;
    this.root.classList.add('sheet-open');
    this.settings.el.inert = false;
    for (const node of this.root.querySelectorAll('.screen.on')) node.inert = true;
    this.#focus(this.settings.items[0], true);
  }

  #closeSettings(restore = true) {
    if (!this.#sheetOpen) return;
    this.root.classList.remove('sheet-open');
    this.settings.el.inert = true;
    for (const node of this.root.querySelectorAll('.screen.on')) node.inert = false;
    if (restore && this.#opener) this.#focus(this.#opener, true);
  }

  #act(button) {
    const { handlers } = this;
    handlers.onSelect?.();
    switch (button.dataset.act) {
      case 'courses': return this.#showCourses();
      case 'settings': return this.#openSettings();
      case 'start': return this.#start(Number(button.dataset.id));
      case 'resume': return handlers.onResume?.();
      case 'restart': return handlers.onRestart?.();
      case 'next': return this.#start(this.result.nextCourseId);
      case 'to-courses': this.#menuView = 'courses'; return handlers.onMenu?.();
      case 'to-title': this.#menuView = 'title'; return handlers.onMenu?.();
    }
  }

  #start(id) {
    this.#courseId = id;
    this.#menuView = 'courses';
    this.handlers.onStart?.(id);
  }

  // Everything the arrow keys can reach on the visible screen, in order.
  #items() {
    if (this.#sheetOpen) return this.settings.items;
    if (this.#screen === 'menu') {
      return [...this.root.querySelectorAll(this.#menuView === 'title' ? '.start, .to-settings' : '.course, .to-settings')];
    }
    if (this.#screen === 'pause') return [...this.root.querySelectorAll('.entry')];
    if (this.#screen === 'results') return [...this.root.querySelectorAll('.actions button')];
    return [];
  }

  #setCurrent(item) {
    this.#current?.closest('.row, button')?.classList.remove('is-focus');
    this.#current = item;
    item?.closest('.row, button')?.classList.add('is-focus');
  }

  #focus(item, silent = false) {
    if (!item || item === this.#current) {
      if (item && document.activeElement !== item) item.focus({ preventScroll: true });
      return;
    }
    this.#setCurrent(item);
    item.focus({ preventScroll: true });
    if (!silent) this.handlers.onHover?.(item.dataset.id ? Number(item.dataset.id) : undefined);
  }

  #move(step) {
    const items = this.#items();
    const at = items.indexOf(this.#current);
    this.#focus(items[(at + step + items.length) % items.length]);
  }

  #key(e) {
    if (this.#screen === 'game' || this.#screen === null || e.ctrlKey || e.metaKey || e.altKey) return;
    const sheet = this.#sheetOpen;
    const press = (selector) => { const button = this.$(selector); if (button) this.#act(button); return Boolean(button); };
    const inCourses = this.#screen === 'menu' && this.#menuView === 'courses';
    const inTitle = this.#screen === 'menu' && this.#menuView === 'title';

    const run = () => {
      switch (e.code) {
        case 'ArrowUp': case 'KeyW':
          if (inCourses && !sheet) this.#focus(this.$('.to-settings'));
          else this.#move(-1);
          return true;
        case 'ArrowDown': case 'KeyS':
          if (inCourses && !sheet) this.#focus(this.$(`.course[data-id="${this.#courseId}"]`));
          else this.#move(1);
          return true;
        case 'ArrowLeft': case 'KeyA':
          if (sheet) this.settings.step(this.#current, -1); else this.#move(-1);
          return true;
        case 'ArrowRight': case 'KeyD':
          if (sheet) this.settings.step(this.#current, 1); else this.#move(1);
          return true;
        case 'Enter': case 'NumpadEnter': case 'Space':
          if (e.repeat) return true;
          if (this.#current?.matches('button')) this.#current.click();
          return true;
      }
      if (e.repeat) return false;
      if (e.code === 'Escape') {
        if (sheet) { this.handlers.onSelect?.(); this.#closeSettings(); return true; }
        if (inCourses) { this.handlers.onSelect?.(); this.#showTitle(); return true; }
        if (this.#screen === 'pause') return press('[data-act="resume"]');
        if (this.#screen === 'results') return press('.actions [data-act="to-courses"]');
        return false;
      }
      if (sheet) return false;
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
      if (digit && (inCourses || inTitle)) return press(`.course[data-id="${digit}"]`);
      if (e.code === 'KeyR' && this.#screen === 'results') return press('.actions [data-act="restart"]');
      return false;
    };

    const early = e.timeStamp < this.#readyAt;
    if (early ? ['Enter', 'Space'].includes(e.code) : run()) e.preventDefault();
    if (inCourses && this.#current?.dataset.id) this.#courseId = Number(this.#current.dataset.id);
  }
}

function resultsHtml(result) {
  const { course, medal: tier, nextMedal: next, splits = [] } = result;
  const { endless } = course;
  const earned = tier && tier !== 'none';
  const score = endless ? result.distance : result.time;
  const big = endless
    ? `${Math.floor(score).toLocaleString('en-US')}<small> m</small>`
    : formatTime(score).replace(/(\.\d+)$/, '<small>$1</small>');

  let compare = endless ? 'First run' : 'First finish';
  if (result.best && result.best !== score) {
    const gap = score - result.best;
    const ahead = endless ? gap >= 0 : gap <= 0;
    const amount = endless ? `${gap < 0 ? '\u2212' : '+'}${formatMetres(Math.abs(gap))}` : formatDelta(gap);
    compare = `<b class="${ahead ? 'ahead' : 'behind'}">${amount}</b>
      <span>${result.isBest ? 'New best' : `Best ${formatScore(course, result.best)}`}</span>`;
  }

  let target = 'Every medal earned';
  if (next) {
    const gap = Math.abs(score - next.time);
    target = `${medalName(next.name)} at ${formatScore(course, next.time)}
      <span>${endless ? `${formatMetres(gap)} further` : `${gap.toFixed(2)} s faster`}</span>`;
  }

  const stats = [
    ['Top speed', `${Math.round(result.topSpeed)}<small> m/s</small>`],
    ['Best flow', `${Math.round(result.bestFlow * 100)}<small>%</small>`],
    ['Falls', result.falls],
    ['Motes', `${result.motes}${result.totalMotes ? `<small> / ${result.totalMotes}</small>` : ''}`],
  ];
  const rows = splits.map((split, i) => {
    const has = split.delta !== null && split.delta !== undefined;
    return `<li style="--d:${(i * 0.035).toFixed(3)}s"><span>${i + 1}</span><b>${formatTime(split.time)}</b>
      <i class="${has ? (split.delta <= 0 ? 'ahead' : 'behind') : ''}">${has ? formatDelta(split.delta) : ''}</i></li>`;
  }).join('');
  const actions = [
    result.nextCourseId ? ['next', 'Next course', 'Enter'] : null,
    ['restart', 'Retry', 'R'],
    ['to-courses', 'Course select', 'Esc'],
  ].filter(Boolean);

  return `
    <div class="scrim scrim-results"></div>
    <div class="res-main">
      <h2 class="res-course">${escapeHtml(course.name)}</h2>
      <p class="res-time">${big}</p>
      <p class="res-compare">${compare}</p>
      <dl class="stats">${stats.map(([name, value], i) => `<div style="--i:${i}"><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
    </div>
    <div class="res-side">
      <div class="res-medal ${earned ? 'earned' : ''}">${medal(tier)}</div>
      <p class="res-tier ${earned ? tier : 'none'}">${earned ? medalName(tier) : 'No medal'}</p>
      <p class="res-next">${target}</p>
      ${rows ? `<ol class="splits ${splits.length > 8 || !splits.some((s) => s.delta) ? 'two' : ''}">${rows}</ol>` : ''}
    </div>
    <nav class="actions" aria-label="Results">${actions.map(([act, label, key]) =>
      `<button class="link" data-act="${act}">${keycap(key)}<span>${label}</span></button>`).join('')}</nav>`;
}
