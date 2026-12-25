import { fresh } from '../net/ranked.js';
import { Flag } from './race/Flag.js';
import './showcase.css';

const UNPLACED = { ...fresh(), placed: 0 };
const FADE_MS = 350;   // a little longer than Profile and the shop take to fade out

// The room beside Profile and beside the shop where the courier stands, see src/game/wardrobe.js, and the banner that hangs
// next to them while there is one to look at.
export class Showcase {
  #pilot = null;   // what a banner says besides the name: { xp, rating }
  #timer = 0;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'showcase';
    this.el.innerHTML = '<div class="showcase-room"></div><div class="showcase-flag" aria-hidden="true"></div>';
    this.flag = new Flag();
    this.el.lastChild.append(this.flag.el);
  }

  get box() { return this.el.firstChild.getBoundingClientRect(); }

  // Asks for their level and their ratings. The banner shows the better one.
  async meet(account) {
    const { id } = account, said = id === null ? null : await account.ranked();
    if (id !== account.id || (id !== null && !said)) return;
    this.#pilot = said && { xp: said.xp, rating: [said.solo, said.team].sort((a, b) => (b.rank ?? -1) - (a.rank ?? -1))[0] };
  }

  // Hangs up `banner` with who they are, { name, color, look }. Null takes it down.
  hang(who, banner) {
    this.el.classList.toggle('has-flag', banner !== null);
    if (banner !== null) this.flag.show({ ...who, banner, xp: this.#pilot?.xp ?? 0 }, this.#pilot?.rating ?? UNPLACED, { me: true });
  }

  // For when they walk out. Thousands of shapes that nobody sees would still count at every change of the page, in flight too, so
  // the banner goes as soon as it has faded, and `clear` takes down everything else that is easily drawn again.
  empty(clear) { this.#timer = setTimeout(() => { this.flag.clear(); clear(); }, FADE_MS); }
  keep() { clearTimeout(this.#timer); }
}
