import { COIN } from '../net/shop.js';

/** A Lumen: a bit of light in a setting of six sides. As high as the type beside it. */
export const coin = () => '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><path fill="#8a4513" d="M12 .4L22.1 6.2V17.8L12 23.6 1.9 17.8V6.2z"/><path fill="#ffc65a" d="M12 2.4L20.4 7.2V16.8L12 21.6 3.6 16.8V7.2z"/><path fill="#ffe7a8" d="M12 2.4L3.6 7.2V16.8L12 12z"/><path fill="#ef9530" d="M20.4 7.2V16.8L12 21.6V12z"/><path fill="#fffdf0" d="M12 4.6L13.9 10.1 19.4 12 13.9 13.9 12 19.4 10.1 13.9 4.6 12 10.1 10.1z"/></svg>';
export const amount = (n) => Math.round(n).toLocaleString('en');
/** A price or a balance as markup, for example the coin and 1,900. A reader that cannot see the coin hears its name. */
export const lumens = (n, sign = '') => `<span class="lumens">${coin()}<b>${sign}${amount(n)}</b><span class="unseen"> ${n === 1 ? COIN.one : COIN.many}</span></span>`;
