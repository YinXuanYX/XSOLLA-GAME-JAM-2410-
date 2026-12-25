import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import './ui.css';
import './touch.css';
import './pad.css';
import { Board } from './Board.js';
import { FriendList } from './Friends.js';
import { Guide } from './Guide.js';
import { Hud } from './Hud.js';
import { HudDemo } from './HudDemo.js';
import { Knocks } from './Knocks.js';
import { Ladder } from './Ladder.js';
import { Profile } from './Profile.js';
import { Settings } from './Settings.js';
import { Shop } from './Shop.js';
import { Touch } from './Touch.js';
import { LayoutEditor } from './LayoutEditor.js';
import { RaceUI } from './RaceUI.js';
import './account.css';
import { normalise } from './layout.js';
import { runLine } from './standing.js';
import { normaliseBinds, primaryCode } from '../game/binds.js';
import { slotOf } from '../game/save.js';
import { logo, medal, keycap, codeCap, setKeyDisplay, crewIcon, slidersIcon, cloudBank } from './art.js';
import { lumens } from './coin.js';
import { onPad } from './pad-art.js';
import { payHtml } from './pay.js';
import { formatTime, formatScore, formatMetres, formatDelta, medalName, MEDALS, escapeHtml } from './format.js';

function legend(binds = normaliseBinds(null)) {
  const customPause = binds.pause.find((c) => c && c !== 'KeyP');
  const rows = [
    [codeCap(primaryCode(binds, 'left')) + onPad('lt'), 'Left hook'],
    [codeCap(primaryCode(binds, 'right')) + onPad('rt'), 'Right hook'],
    [['forward', 'steerLeft', 'back', 'steerRight'].map((id) => codeCap(primaryCode(binds, id))).join('') + onPad('ls'), 'Steer'],
    [onPad('rs'), 'Look', null, 'pad'],
    [codeCap(primaryCode(binds, 'burst')) + onPad('a') + onPad('rb'), 'Burst'],
    [onPad('y'), 'Last gate', null, 'pad'],
    [codeCap(primaryCode(binds, 'restart')) + onPad('view'), 'Restart', 'solo'],
    [codeCap(primaryCode(binds, 'item')) + onPad('x'), 'Use item', 'race'],
    ['<kbd data-on="mouse" class="wide">1-6</kbd>' + onPad('dpad'), 'Emotes', 'race'],
    [keycap('T'), 'Chat', 'race', 'mouse'],
    [`<kbd data-on="mouse" class="wide">Esc</kbd>${customPause ? codeCap(customPause) : ''}${onPad('menu')}`, 'Pause'],
  ];
  return `<ul class="legend">${rows
    .map(([keys, label, only, on]) => `<li${only ? ` data-only="${only}"` : ''}${on ? ` data-on="${on}"` : ''}><span class="keys">${keys}</span>${label}</li>`).join('')}</ul>`;
}

// The title's menu, in the order of its number keys.
const MENU = [
  { act: 'courses', name: 'Play', line: 'Fly a course alone, beat your time and earn medals.' },
  { act: 'ranked', name: 'Ranked', line: 'One race for your rank, alone or three against three.' },
  { act: 'race-open', name: 'Custom lobby', line: 'Race friends online, up to eight people.' },
  { act: 'profile', name: 'Profile', line: 'Your look, your trail, your best runs and your account.' },
  { act: 'shop', name: 'Shop', line: 'Banners, skins and more, for the Lumens you earn by flying.' },
];
const mainHtml = ({ act, name }, i) => `<button class="main" data-act="${act}" data-main="${i}">${keycap(String(i + 1))}<span class="main-name">${name}</span></button>`;

// Keys still held from flight must not press a button on the results screen.
const RESULTS_GUARD_MS = 450;
const WIPE_MS = 250;

const SCREENS = { menu: '.menu', game: '.hud', pause: '.pause', results: '.results', lobby: '.lobby', stage: '.stage', table: '.table', ranked: '.ranked', faceoff: '.faceoff', verdict: '.verdict' };
// Where somebody flies or is about to, and where the list of friends can be opened.
const FLYING = ['game', 'stage', 'faceoff'], RESTING = ['menu', 'lobby', 'ranked', 'results', 'table', 'verdict'];

const calm = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = matchMedia('(orientation: portrait)');

const displayed = (node) => node.getClientRects().length > 0;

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
  #sheet = null;
  #led = 'courses';
  #door = null;
  #editFrom = null;
  #courseId = null;
  #hint = null;
  #veil = { on: false, animation: null };
  screenVersion = 0;

  constructor(handlers) {
    this.handlers = handlers;
    this.course = null;
    this.hud = new Hud();
    this.touch = new Touch({
      onLook: (dx, dy) => handlers.onLook?.(dx, dy),
      // A race cannot restart, so there that button opens the emotes.
      onPress: (action) => (action === 'restart' && this.race.on ? this.race.openTray() : handlers.onPress?.(action)),
    });
    this.settings = new Settings({
      onApply: (values) => {
        this.touch.setLayout(normalise(values.touchLayout), values.touchOpacity);
        this.hud.configure(values);
        this.root.style.setProperty('--hud', values.hudSize);
        this.#applyBinds(values.binds);
      },
      demo: new HudDemo(),
      onChange: (values) => handlers.onSettings?.(values),
      focus: (item) => this.#focus(item),
    });
    this.editor = new LayoutEditor({
      onSave: (values) => this.settings.save(values),
      onClose: () => this.#closeEditor(),
    });

    this.root = document.createElement('div');
    this.root.className = 'soar-ui';
    this.race = new RaceUI(this.#raceHost());
    const host = { items: () => this.#items(), focus: (item) => this.#focus(item), keep: () => this.#keep(), emit: (action, data) => handlers.onProfile?.(action, data), sound: (name, data) => handlers.onSound?.(name, data) };
    this.profile = new Profile(host);
    this.shop = new Shop(host);
    this.board = new Board(host);
    this.ladder = new Ladder(host);
    this.guide = new Guide(host);
    const ui = this;
    Object.assign(host, {
      here: () => this.race.here,
      race: (action, data) => handlers.onRace?.(action, data),
      close: () => this.#closeSheet(),
      note: (text) => this.knocks.note(text),
      listed: () => this.crew.listed,
      get touch() { return ui.input === 'touch'; },
    });
    this.crew = new FriendList(host);
    this.knocks = new Knocks(host);
    this.root.innerHTML = `
      <section class="screen menu" data-view="title">
        <div class="scrim scrim-top"></div><div class="scrim scrim-menu"></div><div class="scrim scrim-title"></div>
        <h1 class="logo">${logo()}</h1>
        <div class="home">
          <nav class="mains" aria-label="Main menu">${MENU.map(mainHtml).join('')}</nav>
          <p class="main-line" role="status"></p>
        </div>
        <p class="flying"><small>Now flying</small><b></b></p>
        <p class="fine"><a href="/privacy.html" target="_blank" rel="noopener">Privacy</a><a href="/terms.html" target="_blank" rel="noopener">Terms</a></p>
        <p class="turn" data-on="touch">Turn your phone sideways for a wider view.</p>
        <div class="corner">
          <button class="purse to-shop" data-act="shop" hidden><span></span></button>
          <button class="link to-board" data-act="board">${keycap('L')}<span>Leaderboard</span></button>
          <button class="link to-friends" data-act="friends" aria-label="Friends">${crewIcon()}<span>Friends</span><b class="crew-online"></b><i class="badge" hidden></i></button>
          <button class="link to-settings" data-act="settings" aria-label="Settings">${slidersIcon()}<span>Settings</span></button>
        </div>
        <nav class="courses" aria-label="Courses"></nav>
        <div class="foot" data-on="mouse pad">${legend()}<span class="go">${keycap('Enter')}Fly</span></div>
      </section>
      <section class="screen pause">
        <div class="scrim scrim-side"></div>
        <div class="pause-in">
          <h2>Paused</h2>
          <p class="pause-run"></p>
          <nav class="list" aria-label="Pause menu">
            <button class="entry" data-act="resume">Resume</button>
            <button class="entry" data-act="restart" data-only="solo">Restart</button>
            <button class="entry" data-act="settings">Settings</button>
            <button class="entry" data-act="layout" data-on="touch">Edit controls</button>
            <button class="entry" data-act="to-courses" data-only="solo">Course select</button>
            <button class="entry" data-act="to-title" data-only="solo">Quit to title</button>
            <button class="entry" data-act="race-leave" data-only="race"><span>Leave race</span></button>
          </nav>
        </div>
        <div class="foot" data-on="mouse pad">${legend()}</div>
      </section>
      <section class="screen results"></section>
      <button class="pad-notice" type="button" hidden></button>
      <div class="veil">${cloudBank()}<i></i></div>`;
    this.root.prepend(this.hud.el, this.race.hud.el, this.touch.el, this.race.hud.top);
    this.race.mount(this.root);
    this.root.querySelector('.menu .logo').before(this.profile.el, this.shop.el);
    this.root.querySelector('.veil').before(this.settings.el, this.board.el, this.ladder.el, this.guide.el, this.crew.el, this.editor.el, this.knocks.el);
    this.$ = (selector) => this.root.querySelector(selector);
    this.$padNotice = this.$('.pad-notice');
    this.$padNotice.addEventListener('click', () => { this.$padNotice.hidden = true; });
    this.setInput('mouse');
    document.body.append(this.root);

    this.root.addEventListener('click', (e) => {
      const button = e.target.closest('[data-act]');
      if (!button || this.editor.el.contains(button)) return;
      if (!this.race.chat.keeps(button) && this.#items().includes(button)) this.#focus(button, true);
      this.#act(button);
    });
    this.root.addEventListener('pointermove', (e) => {
      // The mouse drifting over a button must not take the focus from someone typing or rebinding.
      if (e.pointerType === 'touch' || this.settings.listening || document.activeElement?.matches('input[type="text"]')) return;
      const item = e.target.closest('button, a, label.row');
      if (!item) return;
      const target = item.matches('label') ? item.querySelector('input') : item;
      if (this.#items().includes(target)) this.#focus(target);
    });
    this.root.addEventListener('focusin', (e) => {
      if (this.#items().includes(e.target)) this.#focus(e.target);
    });
    window.addEventListener('keydown', (e) => this.#key(e), true);
    window.addEventListener('resize', () => this.settings.fit());
  }

  setInput(mode) {
    if (mode === this.input) return;
    this.input = mode;
    this.root.dataset.input = mode;
    this.settings.setInput(mode);
    this.touch.release();
    if (this.#current && !displayed(this.#current)) this.#focus(this.#items()[0], true);
  }

  get sheetOpen() { return Boolean(this.#sheet); }

  setPad({ connected = false, style = 'xbox', nonStandard = null } = {}) {
    if (connected) this.root.dataset.pad = 'on';
    else delete this.root.dataset.pad;
    this.root.dataset.padStyle = style;
    const msg = nonStandard ? 'This controller uses a layout the browser does not recognize.' : '';
    this.settings.setPadWarning(msg);
    if (msg) {
      this.$padNotice.innerHTML = `${msg}<b>Dismiss</b>`;
      this.$padNotice.hidden = false;
    } else {
      this.$padNotice.hidden = true;
    }
    if (this.#current && !displayed(this.#current)) this.#focus(this.#items()[0], true);
  }

  setLayoutMap(map) {
    this.settings.setLayoutMap(map);
    this.#applyBinds(this.settings.values.binds, map);
  }

  #applyBinds(raw, layoutMap) {
    const binds = normaliseBinds(raw);
    setKeyDisplay(binds, layoutMap);
    if (!this.root) return;
    const html = legend(binds);
    for (const node of this.root.querySelectorAll('.foot .legend')) node.outerHTML = html;
    this.race.hud.refreshKeys();
    this.race.stage.refreshKeys();
    if (this.#hint) this.hud.hint(this.#hint);
  }

  // Whose account, name and best runs the screens are about: src/game/{account,profile,save}.js, and every course there is.
  join(owners) {
    const { account, friends } = owners, { wallet } = account;
    this.account = account;
    this.friends = friends;
    for (const each of [this.profile, this.shop, this.board, this.ladder, this.crew, this.knocks, this.race]) each.join(owners);
    account.listen(() => this.#paintPlace());
    wallet.listen(() => this.#paintPurse());
    friends.listen((what) => { if (what !== 'news') this.#paintCrew(); });
    this.#paintPurse();
    this.#paintCrew();
  }

  showMenu({ courses, records = {}, settings }) {
    this.courses = courses;
    if (settings) this.settings.load(settings);
    this.showRecords(records);
    if (!courses.some((c) => c.id === this.#courseId)) {
      this.#courseId = (courses.find((c) => !records[slotOf(c)]) || courses[0]).id;
    }
    this.root.dataset.biome = '';
    this.#go('menu');
    if (this.#menuView === 'courses') this.#showCourses();
    else this.#showTitle();
  }

  // Goes to a place by its name in the address: `profile`, `shop`, `friends`, or `board-3` for the leaderboard of map 3.
  visit(place) {
    const course = this.courses.find(({ id }) => place === `board-${id}`);
    if (course) { this.#courseId = course.id; this.#showCourses(); this.#openBoard(course); } else ({ profile: () => this.#showProfile(), shop: () => this.#showShop(), friends: () => this.#openCrew() })[place]?.();
  }

  // The part of the screen that is the courier's, while they are in the dressing room.
  get box() { return (this.#dresser ?? this.profile).box; }

  // Best runs can change at any time, by signing in for one.
  showRecords(records) {
    if (!this.courses) return;
    this.$('.courses').innerHTML = this.courses.map((course) => {
      const record = records[slotOf(course)];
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
    this.#keep();
  }

  // The course the bot behind the menu is flying.
  flying(course) { this.$('.flying b').textContent = course?.name ?? ''; }

  showGame(course) {
    const resumed = this.#screen === 'pause' && this.course?.id === course.id;
    this.course = course;
    this.#courseId = course.id;
    this.root.dataset.biome = course.biome;
    if (!resumed) this.hud.start(course);
    this.#go('game');
    document.activeElement?.blur?.();
  }

  showPause({ race = false } = {}) {
    this.#go('pause');
    this.$('.pause').classList.toggle('is-race', race);
    this.#pauseLine(race ? this.race.placeText(this.race.hud.placeNow) : this.hud?.score);
    this.#focus(this.$('[data-act="resume"]'), true);
  }

  #pauseLine(score) {
    this.$('.pause-run').innerHTML = this.course ? `${escapeHtml(this.course.name)}<b>${score}</b>` : '';
  }

  showResults(result) {
    this.course = result.course;
    this.#courseId = result.course.id;
    this.result = result;
    this.root.dataset.biome = result.course.biome;
    this.$('.results').innerHTML = resultsHtml(result);
    this.hud.hint(null);
    this.#paintPlace();
    result.placed?.then((answer) => {
      result.answer = answer;
      if (this.result !== result) return;
      this.#paintPlace();
      this.#paintPay(answer?.pay);
    });
    this.#go('results', RESULTS_GUARD_MS);
    this.#focus(this.$('.actions button'), true);
  }

  update(dt, hud) {
    if (this.#screen !== 'game') return;
    this.hud.update(dt, hud);
    this.touch.update(hud);
  }

  split(info) { this.hud.split(info); }

  toast(text, tone) { this.hud.toast(text, tone); }

  hint(text) { this.#hint = text; this.hud.hint(text); }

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
    this.$('.veil').classList.toggle('is-on', on);
    state.animation = this.$('.veil').animate(frames, {
      duration: WIPE_MS,
      fill: 'both',
      easing: on ? 'cubic-bezier(.3,.5,.4,1)' : 'cubic-bezier(.6,0,.7,.5)',
    });
    return state.animation.finished;
  }

  // How this run stands on the leaderboard, as far as we know by now.
  #paintPlace() {
    const { result } = this, line = this.$('.res-place');
    if (!line || !this.account) return;
    const text = result.placed ? runLine(this.account, { answer: result.answer, place: this.account.placeOf(result.course), better: result.isBest }) : null;
    line.hidden = !text;
    line.querySelector('span').textContent = text ?? '';
  }

  // What it has brought in, once the server has said so.
  #paintPay(pay) {
    const node = this.$('.res-pay'), html = payHtml(pay);
    if (!node || !html) return;
    node.innerHTML = html;
    if (this.#screen === 'results') this.handlers.onSound?.('paid', pay.earned);
  }

  // What they have to spend, in the corner of the title screen. A guest has nothing yet.
  #paintPurse() {
    const { coins } = this.account.wallet, node = this.$('.to-shop');
    node.hidden = coins === null;
    node.firstChild.innerHTML = coins === null ? '' : lumens(coins);
    this.#keep();
  }

  // How many friends are here, and how many wait for an answer, on every button that leads to them.
  #paintCrew() {
    const { online, waiting } = this.friends;
    for (const button of this.root.querySelectorAll('.to-friends')) {
      const badge = button.querySelector('.badge'), count = button.querySelector('.crew-online');
      badge.hidden = !waiting;
      badge.textContent = waiting;
      if (!count) continue;
      count.textContent = online || '';
      button.setAttribute('aria-label', `Friends${online ? `, ${online} here now` : ''}${waiting ? `, ${waiting} waiting for an answer` : ''}`);
    }
  }

  get #editing() { return this.root.classList.contains('editing'); }
  // The two views with the courier at their side.
  get #dresser() { return this.#screen === 'menu' ? { profile: this.profile, shop: this.shop }[this.#menuView] ?? null : null; }

  #go(screen, guard = 0) {
    if (this.#editing) this.editor.cancel();
    this.#closeSheet(false);
    if (screen !== 'menu' && this.#dresser) this.#view('title');
    this.touch.release();
    this.#screen = screen;
    this.screenVersion++;
    // A key press that caused this call must not also act on the new screen.
    this.#readyAt = performance.now() + guard;
    this.#setCurrent(null);
    this.root.dataset.screen = screen;
    for (const [name, selector] of Object.entries(SCREENS)) this.$(selector).classList.toggle('on', name === screen);
    this.race.chat.show(screen);
    this.knocks.at(FLYING.includes(screen) || (screen === 'pause' && this.race.on));
    this.#setInert();
  }

  // Only the layer on top takes input: the editor, then an open sheet, then the screen.
  #setInert() {
    const editing = this.#editing, sheet = Boolean(this.#sheet);
    for (const each of [this.settings, this.board, this.ladder, this.guide, this.crew]) each.el.inert = this.#sheet !== each || editing;
    this.race.chat.el.inert = sheet || editing;
    this.knocks.el.inert = editing;
    for (const node of this.root.querySelectorAll('.screen')) node.inert = sheet || editing || !node.classList.contains('on');
  }

  // The courier stays in the dressing room on the way from Profile to the shop and back.
  #view(view) {
    const { dataset } = this.$('.menu'), was = dataset.view, dressed = (name) => name === 'profile' || name === 'shop';
    this.#menuView = dataset.view = view;
    if (was === view) return;
    this.screenVersion++;
    if (dressed(was)) this[was].leave();
    if (dressed(was) !== dressed(view)) this.handlers.onProfile?.(dressed(view) ? 'enter' : 'leave');
  }

  // Coming back from a place puts the focus on the entry that led there.
  #showTitle() {
    this.#view('title');
    this.#focus(this.$(`.main[data-act="${this.#led}"]`), true);
  }

  #showCourses() {
    this.#led = 'courses';
    this.#view('courses');
    this.#focus(this.$(`.course[data-id="${this.#courseId}"]`), true);
    this.#current?.scrollIntoView({ block: 'nearest' });
  }

  #showRace() {
    if (this.#menuView === 'race' && this.#current) return;
    this.#led = 'race-open';
    this.#view('race');
    this.#focus(this.race.homeFirst, true);
  }

  #showProfile(key) {
    this.#led = 'profile';
    this.#view('profile');
    this.#focus(this.profile.enter(key), true);
  }

  // `key` is something to go straight to. Whoever followed one from their profile goes back to where they found it.
  #showShop(key) {
    this.#door = this.#menuView === 'profile' ? key : null;
    this.#led = 'shop';
    this.#view('shop');
    this.shop.enter(key);
    this.#focus(this.shop.first, true);
  }

  #back() { if (this.#menuView === 'shop' && this.#door) this.#showProfile(this.#door); else this.#showTitle(); }

  // What the race screens may ask of the rest of the interface.
  #raceHost() {
    const ui = this;
    return {
      root: this.root,
      touch: this.touch,
      get screen() { return ui.#screen; },
      get view() { return ui.#menuView; },
      get current() { return ui.#current; },
      get sheet() { return Boolean(ui.#sheet); },
      emit: (action, data) => this.handlers.onRace?.(action, data),
      select: () => this.handlers.onSelect?.(),
      items: () => this.#items(),
      focus: (item, silent) => this.#focus(item, silent),
      go: (screen) => this.#go(screen),
      fly: (course) => { if (course) this.showGame(course); },
      biome: (name) => { this.root.dataset.biome = name ?? ''; },
      pauseLine: (text) => this.#pauseLine(text),
      // The place where friends could be brought to is another one, or the words on the button with its link are.
      moved: () => this.crew.moved(),
      link: (text) => this.crew.link(text),
      menu: (view) => {
        if (this.#screen !== 'menu') { this.root.dataset.biome = ''; this.#go('menu'); }
        if (view === 'race') this.#showRace(); else this.#showTitle();
      },
    };
  }

  #openSheet(sheet) {
    this.#opener = this.#current;
    this.#sheet = sheet;
    this.screenVersion++;
    sheet.el.classList.add('on');
    this.root.classList.add('sheet-open');
    this.#setInert();
    this.#focus(sheet.first ?? this.#items()[0], true);
  }

  #closeSheet(restore = true) {
    if (!this.#sheet) return;
    this.settings.cancel();
    this.#sheet.el.classList.remove('on');
    this.#sheet = null;
    this.screenVersion++;
    this.root.classList.remove('sheet-open');
    this.#setInert();
    if (!restore || !this.#opener) return;
    this.#setCurrent(this.#opener);
    if (this.#opener.isConnected) this.#opener.focus({ preventScroll: true }); else this.#keep();
  }

  // The map a button is about: its own, the one just flown, or the card with the focus.
  #boardOf({ dataset }) {
    const id = dataset.board ? Number(dataset.board) : this.#screen === 'results' ? this.result.course.id : this.#courseId;
    return this.board.courses.find((c) => c.id === id);
  }

  #openBoard(course) {
    if (this.#sheet) return;
    this.board.show(course);
    this.#openSheet(this.board);
  }

  // The friends come over whatever else is open.
  #openCrew(tab) {
    if (this.#sheet === this.crew) return this.#closeSheet();
    this.#closeSheet();
    this.crew.show(tab);
    this.#openSheet(this.crew);
  }

  // News from the server or another tab can draw what had the focus anew, or take it away.
  #keep() {
    const items = this.#items(), was = this.#current;
    if (!was || items.includes(was)) return;
    const { act, id } = was.dataset, same = items.find((n) => act && n.dataset.act === act && n.dataset.id === id);
    this.#focus(same ?? (this.#sheet ?? this.#dresser)?.first ?? items[0], true);
  }

  #openEditor() {
    const { touchLayout, touchOpacity } = this.settings.values;
    this.#editFrom = this.#current;
    this.screenVersion++;
    this.root.classList.add('editing');
    this.#setInert();
    this.#setCurrent(null);
    this.editor.open({ layouts: normalise(touchLayout), opacity: touchOpacity });
  }

  #closeEditor() {
    if (!this.#editing) return;
    this.screenVersion++;
    this.root.classList.remove('editing');
    this.#setInert();
    this.#focus(this.#editFrom, true);
  }

  #act(button) {
    const { handlers } = this;
    handlers.onSelect?.();
    switch (button.dataset.act) {
      case 'courses': return this.#showCourses();
      case 'profile': return this.#showProfile();
      case 'shop': return this.#showShop(button.dataset.key);
      case 'back': return this.#back();
      case 'settings': this.settings.demo.over(this.#courseId ?? 1); return this.#openSheet(this.settings);
      case 'set-tab': this.settings.turn(button.dataset.tab); return this.#focus(button, true);
      // A button to invite somebody names the list. The one in the corner leads to whatever waits.
      case 'friends': return this.#openCrew(button.dataset.tab);
      case 'close': return this.#closeSheet();
      case 'board': return this.#openBoard(this.#boardOf(button));
      case 'board-turn': return this.board.turn(Number(button.dataset.step));
      case 'board-retry': return this.board.retry();
      case 'ranked-ladder': case 'ranked-races': this.ladder.show(button.dataset.act === 'ranked-races' ? 'flights' : this.race.pilot.mode); return this.#openSheet(this.ladder);
      case 'ranked-guide': this.guide.show(this.race.pilot.rating, this.race.pilot.mode); return this.#openSheet(this.guide);
      // Google may open in this tab, so each of these says where to be afterwards.
      case 'sign-in': return this.#screen === 'ranked' ? handlers.onRace?.('ranked-sign-in') : this.#sheet === this.crew ? handlers.onRace?.('crew-sign-in') : this.account.signIn(this.#sheet === this.board ? `board-${this.board.course.id}` : this.#dresser === this.shop ? 'shop' : 'profile');
      case 'layout': return this.#openEditor();
      case 'reset-binds': return this.settings.resetBinds();
      case 'start': return this.#start(Number(button.dataset.id));
      case 'resume': return handlers.onResume?.();
      case 'restart': return handlers.onRestart?.();
      case 'next': return this.#start(this.result.nextCourseId);
      case 'to-courses': this.#menuView = 'courses'; return handlers.onMenu?.();
      case 'to-title': this.#menuView = 'title'; return handlers.onMenu?.();
      case 'ranked': this.#led = 'ranked'; return this.race.act('ranked', button);
      default: ({ me: this.profile, shop: this.shop, ladder: this.ladder, friend: this.crew, knock: this.knocks }[button.dataset.act.split('-')[0]] ?? this.race).act(button.dataset.act, button);
    }
  }

  #start(id) {
    this.#courseId = id;
    this.#menuView = 'courses';
    this.handlers.onStart?.(id);
  }

  // Everything the arrow keys can reach on the visible screen, in order.
  #items() {
    if (this.#editing) return [];
    if (this.#sheet) return this.#sheet.items.filter(displayed);
    const race = this.race.items(this.#screen, this.#menuView);
    if (race) return [...race, ...(this.#screen === 'menu' ? this.root.querySelectorAll('.corner button') : [])].filter(displayed);
    const selector = {
      menu: { title: '.main, .corner button', courses: '.corner button, .course', profile: '.dresser :is(button, input, a), .corner button', shop: '.shopper button, .corner button' }[this.#menuView],
      pause: '.entry',
      results: '.res-place, .actions button',
    }[this.#screen];
    return selector ? [...this.root.querySelectorAll(selector)].filter(displayed) : [];
  }

  #setCurrent(item) {
    const mark = (node, on) => (node?.closest('.row, .field, button') ?? node)?.classList.toggle('is-focus', on);
    mark(this.#current, false);
    this.#current = item;
    mark(item, true);
    if (item?.matches('.course')) this.#courseId = Number(item.dataset.id);
    if (item?.dataset.main) this.$('.main-line').textContent = MENU[item.dataset.main].line;
  }

  #focus(item, silent = false) {
    if (!item || item === this.#current) {
      if (item && document.activeElement !== item) item.focus({ preventScroll: true });
      return;
    }
    this.#setCurrent(item);
    item.focus({ preventScroll: true });
    // The number of a course opens that course behind the menu. Other buttons have the number of a seat, or of anything else.
    if (!silent) this.handlers.onHover?.(item.matches('.course') ? Number(item.dataset.id) : undefined);
  }

  #move(step) {
    const items = this.#items();
    const at = items.indexOf(this.#current);
    this.#focus(items[(at + step + items.length) % items.length]);
    this.#current?.scrollIntoView({ block: 'nearest' });
  }

  // Up and down between the rows of course cards. Above the top row sits Settings.
  #climb(step) {
    const cards = [...this.root.querySelectorAll('.course')], at = cards.indexOf(this.#current);
    if (at < 0) return step > 0 && this.#focus(cards.find((card) => Number(card.dataset.id) === this.#courseId));
    const wide = cards.filter((card) => card.offsetTop === cards[0].offsetTop).length, to = at + step * wide;
    if (to < 0) this.#focus(this.$('.to-settings'));
    else if (to < cards.length || Math.floor(at / wide) < Math.floor((cards.length - 1) / wide)) this.#focus(cards[Math.min(to, cards.length - 1)]);
  }

  #key(e) {
    if (this.#screen === null || e.ctrlKey || e.metaKey || e.altKey || this.race.chat.owns(e)) return;
    if (this.#screen === 'game') { if (this.race.flightKey(e)) e.preventDefault(); return; }
    const typing = e.target.matches?.('input[type="text"]');
    if (!typing && !this.#editing && !this.#veil.on && this.knocks.key(e)) { this.handlers.onSelect?.(); return e.preventDefault(); }
    if (this.#editing) {
      if (e.code === 'Escape') { e.preventDefault(); this.handlers.onSelect?.(); this.editor.cancel(); }
      return;
    }
    const sheet = this.#sheet;
    if ((sheet ?? this.#dresser)?.key?.(e, this.#current)) return e.preventDefault();
    if ((sheet || this.#dresser) && typing) return;
    if (!sheet && this.race.items(this.#screen, this.#menuView)) {
      if (this.race.key(e, this.#current)) return e.preventDefault();
      if (e.target.matches?.('input')) return;
    }
    const press = (selector) => { const button = this.$(selector); if (button) this.#act(button); return Boolean(button); };
    const inCourses = this.#screen === 'menu' && this.#menuView === 'courses';
    // Courses sit in rows, except in portrait where they are a list.
    const inRow = inCourses && !sheet && !portrait.matches;
    const inTitle = this.#screen === 'menu' && this.#menuView === 'title';

    const run = () => {
      switch (e.code) {
        case 'ArrowUp': case 'KeyW':
          if (inRow) this.#climb(-1);
          else this.#move(-1);
          return true;
        case 'ArrowDown': case 'KeyS':
          if (inRow) this.#climb(1);
          else this.#move(1);
          return true;
        case 'ArrowLeft': case 'KeyA':
          if (sheet) sheet.step(this.#current, -1); else this.#move(-1);
          return true;
        case 'ArrowRight': case 'KeyD':
          if (sheet) sheet.step(this.#current, 1); else this.#move(1);
          return true;
        case 'Enter': case 'NumpadEnter': case 'Space':
          if (e.repeat) return true;
          if (this.#current?.matches('button, a')) this.#current.click();
          return true;
      }
      if (e.repeat) return false;
      if (e.code === 'Escape') {
        if (sheet) { this.handlers.onSelect?.(); this.#closeSheet(); return true; }
        if (inCourses || this.#dresser) { this.handlers.onSelect?.(); this.#back(); return true; }
        if (this.#screen === 'pause') return press('[data-act="resume"]');
        if (this.#screen === 'results') return press('.actions [data-act="to-courses"]');
        return false;
      }
      if (e.code === 'KeyF' && (!sheet || sheet === this.crew) && RESTING.includes(this.#screen)) { this.handlers.onSelect?.(); this.#openCrew(); return true; }
      if (sheet) return false;
      if (e.code === 'KeyL' && inCourses) return press('.to-board');
      if (e.code === 'KeyL' && this.#screen === 'results') return press('.res-place:not([hidden])');
      const digit = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1];
      if (inCourses && digit) return press(`.course[data-id="${digit === '0' ? 10 : digit}"]`);
      if (inTitle && digit > 0) { this.#focus(this.$(`[data-main="${digit - 1}"]`), true); return press(`[data-main="${digit - 1}"]`); }
      if (this.#screen === 'pause' && this.race.chatKey(e)) return true;
      if (e.code === 'KeyR' && this.#screen === 'results') return press('.actions [data-act="restart"]');
      return false;
    };

    const early = e.timeStamp < this.#readyAt;
    if (early ? ['Enter', 'Space'].includes(e.code) : run()) e.preventDefault();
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
    <div class="res-in"><div class="res-main">
      <h2 class="res-course">${escapeHtml(course.name)}</h2>
      <p class="res-time">${big}</p>
      <p class="res-compare">${compare}</p>
      <div class="res-news"><button class="link res-place" data-act="board" hidden>${keycap('L')}<span role="status"></span></button><p class="res-pay pay" role="status"></p></div>
      <dl class="stats">${stats.map(([name, value], i) => `<div style="--i:${i}"><dt>${name}</dt><dd>${value}</dd></div>`).join('')}</dl>
    </div>
    <div class="res-side">
      <div class="res-medal ${earned ? 'earned' : ''}">${medal(tier)}</div>
      <p class="res-tier ${earned ? tier : 'none'}">${earned ? medalName(tier) : 'No medal'}</p>
      <p class="res-next">${target}</p>
      ${rows ? `<ol class="splits ${splits.length > 8 || !splits.some((s) => s.delta) ? 'two' : ''}">${rows}</ol>` : ''}
    </div></div>
    <nav class="actions" aria-label="Results">${actions.map(([act, label, key]) =>
      `<button class="link" data-act="${act}">${keycap(key)}<span>${label}</span></button>`).join('')}</nav>`;
}
