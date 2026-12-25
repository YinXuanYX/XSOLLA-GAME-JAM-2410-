import { medal } from './art.js';
import './courses.css';
import { MEDALS, escapeHtml, formatMetres, formatScore, medalName } from './format.js';
import { mapPicture } from './race/art.js';
import { placeText } from './standing.js';

const rankOf = (record) => MEDALS.indexOf(record?.medal);   // -1 while there is none
const lengthText = ({ endless, length }) => (endless ? 'No end' : length ? `${(length / 1000).toFixed(1)} km` : null);

// The next medal and what is missing to it, in words.
function goalText(course, record) {
  const name = MEDALS[rankOf(record) + 1];
  if (!name) return 'Every medal earned';
  const mark = course.medals[name], { best } = record ?? {};
  if (!best) return `${course.endless ? 'Fly' : 'Finish under'} ${formatScore(course, mark)} for ${medalName(name)}`;
  return course.endless ? `${formatMetres(Math.ceil(mark - best))} to ${medalName(name)}` : `${(best - mark).toFixed(2)} s to ${medalName(name)}`;
}

const bestText = (course, record) => (record?.best ? formatScore(course, record.best) : '');

// `first`: the one to begin with, for somebody who has not flown anything yet.
export const cardHtml = (course, record, i, first) => {
  const best = bestText(course, record), label = `${course.name}. ${course.tagline} ${best ? `Your best is ${best}` : 'Not flown yet'}. ${goalText(course, record)}.`;
  return `<button class="course" data-act="start" data-id="${Number(course.id)}" style="--i:${i}" aria-label="${escapeHtml(label)}">${mapPicture(course)}
    <span class="course-in"><span class="course-id">${Number(course.id)}</span>${rankOf(record) < 0 ? '' : medal(record.medal)}
      <span class="course-name">${escapeHtml(course.name)}</span><span class="course-best">${best || (first ? 'Start here' : '')}</span></span></button>`;
};

const goalHtml = (course, name, i, got) => `<li class="goal${i <= got ? ' is-earned' : i === got + 1 ? ' is-next' : ''}">${medal(name)}<b>${medalName(name)}</b><span>${formatScore(course, course.medals[name])}</span></li>`;

// What there is to know about the course with the focus. `place`: the player's own on its leaderboard, or null.
export function aboutHtml(course, record, place) {
  const best = bestText(course, record), got = rankOf(record);
  const facts = [best ? `Your best <b>${best}</b>` : 'Not flown yet', place && `<b>${placeText(place)}</b>`, lengthText(course)].filter(Boolean);
  return `<div class="about-what"><h2>${escapeHtml(course.name)}</h2><p class="about-line">${escapeHtml(course.tagline)}</p><p class="about-facts">${facts.map((fact) => `<span>${fact}</span>`).join('')}</p></div>
    <div class="about-goals"><ol>${MEDALS.map((name, i) => goalHtml(course, name, i, got)).join('')}</ol><p>${goalText(course, record)}</p></div>`;
}
