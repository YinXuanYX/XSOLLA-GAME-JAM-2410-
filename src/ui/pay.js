import { amount, lumens } from './coin.js';
import { payParts } from './shop-logic.js';

/** What a flight has paid, as markup: the sum, and what it is made of. Nothing when it paid nothing. `pay` is as the server sends it. */
export function payHtml(pay) {
  if (!pay?.earned) return '';
  const parts = payParts(pay);
  return `${lumens(pay.earned, '+')}<span class="pay-parts">${parts.map(({ word, amount: n }) => `<i>${word}${parts.length > 1 ? ` <b>${amount(n)}</b>` : ''}</i>`).join('')}</span>`;
}
