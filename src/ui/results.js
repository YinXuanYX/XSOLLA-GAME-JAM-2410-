import { keycap, medal } from './art.js';
import { escapeHtml, formatDelta, formatMetres, formatScore, formatTime, medalName } from './format.js';
import { chartOf, headline, partText } from './results-logic.js';
import './results.css';

const NAMED = 16;       // more gates than this only have every fifth one named
const plain = (html) => html.replace(/<[^>]+>/g, '');

// A bar for each part, up for time won and down for time lost.
function chartHtml(review) {
  const { parts, against } = review, { zero, worst, bars: heights } = chartOf(review), says = headline(review);
  const bars = parts.map((p, i) => `<li class="${p.lost > 0 ? 'is-lost' : 'is-won'}${i === worst ? ' is-worst' : ''}" data-part="${i}" style="--h:${heights[i].toFixed(4)};--d:${i}">
    <i></i>${p.falls ? '<b></b>' : ''}<small>${parts.length <= NAMED || (i + 1) % 5 === 0 ? i + 1 : ''}</small></li>`).join('');
  return `<figure class="res-parts" role="img" aria-label="${escapeHtml(plain(says))}">
    <figcaption>${against === 'best' ? 'Against your best run' : `Against ${medalName(against)} pace`}</figcaption>
    <ol style="--zero:${zero.toFixed(4)}">${bars}</ol><p class="res-say">${says}</p></figure>`;
}

// Shows what belongs to the bar that is pointed at, and the headline again once none is.
export function pointAt(root, target, review) {
  const say = root.querySelector('.res-say'), bar = target?.closest?.('.res-parts li') ?? null;
  if (!say || !review) return;
  for (const node of root.querySelectorAll('.res-parts li')) node.classList.toggle('is-on', node === bar);
  say.innerHTML = bar ? partText(review, Number(bar.dataset.part)) : headline(review);
}

export function resultsHtml(result) {
  const { course, medal: tier, nextMedal: next, review } = result, { endless } = course;
  const earned = tier && tier !== 'none', score = endless ? result.distance : result.time;
  const big = endless
    ? `${Math.floor(score).toLocaleString('en-US')}<small> m</small>`
    : formatTime(score).replace(/(\.\d+)$/, '<small>$1</small>');

  let compare = endless ? 'First run' : 'First finish';
  if (result.best && result.best !== score) {
    const gap = score - result.best, ahead = endless ? gap >= 0 : gap <= 0;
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
    ...(endless ? [['Time', formatTime(result.time).replace(/(\.\d+)$/, '')], ['Places', result.places]] : []),
    ['Top speed', `${Math.round(result.topSpeed)}<small> m/s</small>`],
    ...(endless ? [] : [['Best flow', `${Math.round(result.bestFlow * 100)}<small>%</small>`]]),
    ['Falls', result.falls],
    ...(endless ? [] : [['Motes', `${result.motes}${result.totalMotes ? `<small> / ${result.totalMotes}</small>` : ''}`]]),
  ];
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
      ${review ? chartHtml(review) : ''}
    </div></div>
    <nav class="actions" aria-label="Results">${actions.map(([act, label, key]) =>
      `<button class="link" data-act="${act}">${keycap(key)}<span>${label}</span></button>`).join('')}</nav>`;
}
