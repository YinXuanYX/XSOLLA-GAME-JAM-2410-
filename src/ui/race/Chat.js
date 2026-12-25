import { CHAT, cleanChat, mayChat } from '../../net/protocol.js';
import { calm } from '../Hud.js';
import { keycap } from '../art.js';
import { isEnter } from '../steer.js';
import { colourOf, emoteRow, speech } from './art.js';
import { Lines } from './logic.js';

const FRESH_MS = 9000;   // how long a new line stays over the race
const SLOW = 'One moment. You are sending lines too fast.';
// Screens with room to keep the chat open next to everything else.
const roomy = matchMedia('(orientation: landscape) and (min-width: 1000px) and (min-height: 501px)');
const mouse = matchMedia('(pointer: fine)');

// It has two views. `panel` is the whole chat. `feed` is only the newest lines, over a race or on a small screen.
export class Chat {
  #host;
  #screen = null;
  #open = false;
  #lines = new Lines();
  #unread = 0;
  #sent = [];
  #muted = new Set();
  #opener = null;

  // host: { send(text), leave() } where leave gives the focus back to the screen underneath.
  constructor(host) {
    this.#host = host;
    this.el = document.createElement('aside');
    this.el.className = 'chat';
    this.el.setAttribute('aria-label', 'Chat');
    this.el.innerHTML = `
      <button class="chat-open" data-act="chat-open" aria-label="Open chat">${speech()}<span class="chat-last"></span><b class="chat-unread"></b></button>
      <div class="chat-box">
        <header class="chat-head"><h3>Chat</h3><button class="link chat-close" data-act="chat-close"><span>Close</span></button></header>
        <ol class="chat-log" role="log" aria-live="polite"></ol>
        <p class="chat-empty"></p>
        <div class="emotes" role="group" aria-label="Emotes">${emoteRow()}</div>
        <div class="chat-say">
          <label class="field"><input type="text" name="chat" maxlength="${CHAT.length}" autocomplete="off" enterkeyhint="send"></label>
          <button class="link" data-act="chat-send"><span>Send</span></button>
        </div>
        <p class="chat-note" role="status"></p>
      </div>
      <p class="chat-tip" data-on="mouse">${keycap('T')}Chat</p>`;
    const $ = (selector) => this.el.querySelector(selector);
    this.$log = $('.chat-log');
    this.$input = $('input');
    this.$note = $('.chat-note');
    this.$unread = $('.chat-unread');
    this.$latest = $('.chat-last');
    this.$empty = $('.chat-empty');

    this.$input.addEventListener('keydown', (e) => this.#key(e));
    this.$input.addEventListener('input', () => { this.$note.textContent = ''; });
    this.$input.addEventListener('focus', () => { if (this.#open) this.#paint(); else this.open(); });
    this.$input.addEventListener('blur', () => { if (this.#flying) this.close(); else this.#paint(); });
    // On a mouse the hooks keep working while you type. On a touch screen a finger on the game means back to flying.
    addEventListener('pointerdown', (e) => { if (this.#flying && this.typing && e.pointerType === 'touch' && !this.el.contains(e.target)) this.close(); }, true);
    addEventListener('mousedown', (e) => { if (this.#flying && this.typing && !this.el.contains(e.target)) e.preventDefault(); }, true);
    // Pressing Send or an emote does not take the line from whoever is writing: over a race it would close before it was sent,
    // and in a lobby the next letters would be keys. It also keeps the keyboard of a phone up.
    this.el.addEventListener('mousedown', (e) => { if (this.typing && !e.target.closest('input, .chat-log')) e.preventDefault(); });
    // All of the bar is the field, not only the text in it.
    $('.chat-say').addEventListener('click', (e) => { if (!e.target.closest('button')) this.$input.focus({ preventScroll: true }); });
    // A tap on a line shows what can be done with it. A mouse only has to point.
    this.$log.addEventListener('click', (e) => {
      const line = e.target.closest('li');
      for (const node of this.$log.children) node.classList.toggle('is-picked', node === line && !node.matches('.is-picked'));
    });
    roomy.addEventListener('change', () => { this.#open = this.typing; this.#paint(); });
    // A phone's keyboard lies over the page, so the open chat ends where the keyboard begins.
    const view = window.visualViewport;
    view?.addEventListener('resize', () => { this.el.style.setProperty('--keys', `${Math.max(0, innerHeight - view.height - view.offsetTop)}px`); this.#toEnd(); });
    this.reset();
  }

  get typing() { return document.activeElement === this.$input; }
  // Whether pressing this leaves the focus with the line being written.
  keeps(node) { return this.typing && this.el.contains(node); }
  // Whether a key belongs to the text. Up and down leave the field for the buttons around it, unless you are flying.
  owns(e) { return this.typing && (this.#flying || composing(e) || !['ArrowUp', 'ArrowDown'].includes(e.code)); }
  get docked() { return roomy.matches && !this.#flying; }
  // Open on top of a screen, so Esc closes it before anything else.
  get covers() { return this.#open && !this.docked; }
  get items() { return this.el.dataset.view === 'panel' ? [...this.el.querySelectorAll('.emotes button, input, [data-act="chat-send"], .chat-close')] : [this.el.querySelector('.chat-open')]; }

  reset() {
    this.#lines.reset();
    this.#unread = this.#sent.length = 0;
    this.#muted.clear();
    this.$log.textContent = this.$input.value = this.$note.textContent = '';
    this.#label();
    this.#open = false;
    this.#paint();
  }

  show(screen) {
    if (screen === this.#screen) return;
    this.#screen = screen;
    if (this.#flying || (screen === 'stage' && this.covers)) this.close();
    this.#paint();
    this.#toEnd();
  }

  // Who reads it: everyone in the `lobby`, the `party` or the `race`.
  among(where) {
    this.$empty.textContent = `Say hello. Everyone in the ${where} can read this.`;
    this.$input.setAttribute('aria-label', `Write to everyone in the ${where}`);
  }

  // `key` is the key that opened it. While it stays down it must not write itself.
  open(key = null) {
    this.#opener = key;
    this.#open = true;
    this.#paint();
    this.#toEnd();
    // Opening it in the lobby on a phone is for reading, so the keyboard waits for a tap on the field.
    if (!this.typing && (this.#flying || mouse.matches)) this.$input.focus({ preventScroll: true });
  }

  // Returns whether there was anything to close.
  close() {
    const was = this.#open;
    this.#open = false;
    if (this.typing) this.$input.blur();
    this.#paint();
    if (was) this.#host.leave();
    return was;
  }

  // Lines from the room or the party, see `Lines`. `me` is my id. Returns true when somebody else said something new.
  add(lines, me, old = false) {
    const { fresh, quiet } = this.#lines.take(lines, old);
    for (const line of fresh) this.#line(line, me, quiet);
    if (quiet) return false;
    const theirs = fresh.filter((line) => line.id !== me && !this.#muted.has(line.id)).length;
    if (this.el.dataset.view === 'feed' && theirs) { this.#unread += theirs; this.#paint(); }
    return theirs > 0;
  }

  // The room did not take this line, because it came too soon after the others.
  hush(text) {
    if (this.$input.value) this.tell(`Not sent: ${text}`);
    else this.$input.value = text;
    this.$note.textContent = SLOW;
  }

  // Something the lobby itself has to say. News `about` the same thing replaces the news right before it.
  tell(text, { about = '', action } = {}) {
    const last = this.$log.lastElementChild;
    if (about && last?.dataset.about === about) { last.textContent = text; return; }
    const node = document.createElement('li');
    node.className = 'chat-news';
    node.dataset.about = about;
    node.textContent = text;
    if (action) node.append(' ', button(action.act, action.id, action.label));
    this.#put(node);
  }

  mute(id, name) {
    this.#muted.add(id);
    for (const node of this.$log.querySelectorAll(`[data-from="${id}"]`)) node.hidden = true;
    this.#label();
    this.tell(`You muted ${name}.`, { action: { act: 'chat-unmute', id, label: 'Undo' } });
  }

  unmute(id) {
    this.#muted.delete(id);
    for (const node of this.$log.querySelectorAll(`[data-from="${id}"]`)) node.hidden = false;
    this.#label();
    this.$log.querySelector(`[data-act="chat-unmute"][data-id="${id}"]`)?.closest('li').remove();
  }

  // The one way out of the field, by Enter and by Send. Afterwards the next line can follow at once.
  send() {
    const text = cleanChat(this.$input.value);
    if (!this.#flying && !this.typing && mouse.matches) this.$input.focus({ preventScroll: true });
    if (text && !mayChat(this.#sent, performance.now())) { this.$note.textContent = SLOW; return; }
    this.$input.value = this.$note.textContent = '';
    if (text) this.#host.send(text);
    if (this.#flying) this.close();
  }

  get #flying() { return this.#screen === 'game'; }

  #key(e) {
    if (!this.owns(e)) return;
    e.stopPropagation();
    if (composing(e)) return;
    if (e.repeat && e.code === this.#opener) return e.preventDefault();
    this.#opener = null;
    if (isEnter(e)) { e.preventDefault(); if (!e.repeat) this.send(); }
    else if (e.code === 'Escape') { e.preventDefault(); this.close(); }
    else if (e.code === 'Tab' && this.#flying) e.preventDefault();
  }

  #line({ id, name, color, text }, me, old) {
    const node = document.createElement('li'), who = document.createElement('b');
    node.dataset.from = id;
    node.hidden = this.#muted.has(id);
    node.dataset.line = `${name}: ${text}`;
    node.classList.toggle('is-me', id === me);
    who.textContent = name;
    who.style.setProperty('--c', colourOf(color));
    node.append(who, ' ', text);
    if (id !== me) node.append(button('chat-mute', id, 'Mute', name));
    this.#put(node, old);
    this.#label();
    if (id === me) this.#toEnd();
  }

  #put(node, old = false) {
    const { $log } = this, atEnd = $log.scrollHeight - $log.scrollTop - $log.clientHeight < 24;
    if (!old) {
      node.classList.add('is-fresh');
      setTimeout(() => node.classList.remove('is-fresh'), FRESH_MS);
    }
    $log.append(node);
    while ($log.children.length > CHAT.keep * 2) $log.firstChild.remove();
    if (!old && !calm.matches) node.animate([{ opacity: 0, transform: 'translateX(1rem)' }, {}], { duration: 220, easing: 'cubic-bezier(.12,.8,.2,1)' });
    if (atEnd) this.#toEnd();
  }

  // The button on a small screen carries the last line that may be seen.
  #label() { this.$latest.textContent = [...this.$log.querySelectorAll('[data-line]:not([hidden])')].at(-1)?.dataset.line ?? 'Chat'; }

  #toEnd() { this.$log.scrollTop = this.$log.scrollHeight; }

  #paint() {
    const panel = this.#open || this.docked;
    if (panel) this.#unread = 0;
    this.el.dataset.view = panel ? 'panel' : 'feed';
    this.el.classList.toggle('is-over', this.covers);
    this.$unread.textContent = this.#unread ? Math.min(99, this.#unread) : '';
    this.$input.placeholder = this.docked && !this.typing ? 'Press T to chat' : 'Say something';
  }
}

// Someone choosing a Chinese, Japanese or Korean word. Safari reports the Enter that ends it only by this old number.
const composing = (e) => e.isComposing || e.keyCode === 229;

function button(act, id, label, name = '') {
  const node = document.createElement('button');
  Object.assign(node.dataset, { act, id, name });
  node.textContent = label;
  return node;
}
