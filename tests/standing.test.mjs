import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BANNERS } from '../src/net/banners.js';
import { CRESTS, REACHES, SCARVES, OUTFITS, TINTS, TRAILS, VAPOURS, cleanLook } from '../src/net/looks.js';
import { COLORS } from '../src/net/protocol.js';
import { cloth } from '../src/ui/cloth.js';
import { accountLine, boardPitch, placeText, runLine } from '../src/ui/standing.js';
import { inkArt, reachArt, trailArt } from '../src/ui/trail.js';

const LAP = { id: 1, name: 'First Light' }, STORM = { id: 4, endless: true };
const guest = { state: 'out', why: null, id: null }, player = { state: 'in', why: null, id: 'p1' };

test('places read the way people say them', () => {
  assert.deepEqual([[1, 1], [2, 9], [3, 12], [11, 400], [21, 21], [112, 400]].map(([place, of]) => placeText({ place, of })), ['1st of 1', '2nd of 9', '3rd of 12', '11th of 400', '21st of 21', '112th of 400']);
});

test('every way the account can stand has a plain sentence of its own', () => {
  const said = [
    { state: 'asking', why: null, id: null }, { state: 'asking', why: null, id: 'p1' }, guest, { ...guest, why: 'google' }, { ...guest, why: 'ended' }, player,
    { state: 'lost', why: null, id: null }, { state: 'lost', why: null, id: 'p1' }, { state: 'none', why: null, id: null },
  ].map(accountLine);
  assert.equal(new Set(said).size, said.length);
  for (const line of said) assert.match(line, /^[A-Z][^!\u2013\u2014]+\.$/, line);
});

test('a guest hears what goes up, with their own time when it can', () => {
  assert.equal(boardPitch(guest, LAP), 'See how fast others fly this map, and put your own time up.');
  assert.equal(boardPitch(guest, LAP, 36.42), 'See how fast others fly this map, and put your 0:36.42 up.');
  assert.equal(boardPitch(guest, STORM, 5230), 'See how far others get on this map, and put your 5,230 m up.');
  assert.match(boardPitch({ ...guest, why: 'google' }, LAP), /did not work/);
});

test('the line under a run follows what the server says', () => {
  const placed = { better: true, best: 36.4, place: 3, of: 12 };
  assert.equal(runLine(player, { better: true }), 'Fetching your place');
  assert.equal(runLine(player, { answer: placed, better: true }), '3rd of 12 on the leaderboard');
  assert.equal(runLine(player, { answer: { ...placed, better: false }, better: false }), 'Still 3rd of 12 on the leaderboard');
  assert.equal(runLine(player, { answer: placed, place: { place: 2, of: 13 }, better: true }), '2nd of 13 on the leaderboard', 'news since then counts');
  assert.match(runLine(player, { answer: { refused: true }, better: true }), /did not pass/);
  assert.match(runLine(player, { answer: null, better: true }), /on its way/);
  assert.match(runLine({ ...player, state: 'lost' }, { answer: null, better: true }), /^No connection.*later$/);
  assert.equal(runLine({ ...player, state: 'lost' }, { answer: null, better: false }), 'No connection to the leaderboard');
});

test('a guest reads that signing in puts the run up, and then where it stands', () => {
  assert.equal(runLine(guest, { answer: null, better: true }), 'Sign in to put this run on the leaderboard');
  assert.equal(runLine(guest, { answer: null, better: false }), 'Sign in to put your best run on the leaderboard');
  assert.equal(runLine({ ...guest, state: 'asking' }, { answer: null, better: true }), 'Fetching your place');
  assert.equal(runLine(player, { answer: null, place: { place: 1, of: 4 }, better: true }), '1st of 4 on the leaderboard');
  assert.equal(runLine({ ...guest, state: 'none' }, { answer: null, better: true }), null, 'a server without sign-in says nothing');
});

test('every scarf has a swatch of its own, in the colours it is worn in', () => {
  const drawn = SCARVES.map(({ id }) => cloth({ look: cleanLook({ scarf: id }) }));
  assert.equal(new Set(drawn).size, SCARVES.length);
  for (const svg of drawn) assert.ok(!/NaN|undefined| id=/.test(svg) && svg.includes('#dc1830') && svg.includes('#1a6fe0'), svg);
  const jade = cloth({ look: cleanLook({ scarf: 'stripes', duo: false }), color: 1 });
  assert.ok(jade.includes(`#${COLORS[1].hex.toString(16)}`) && !jade.includes('#dc1830'));
});

test('everything there is to wear has a place on the smallest phone', () => {
  assert.ok(OUTFITS.length <= 10, 'two lines of five outfit cards');
  for (const { skins } of OUTFITS) assert.ok(skins.length <= 14, 'two lines of seven paints');
  // Two rows of each part fit there, see `.tiles` in src/ui/account.css.
  for (const [part, list, wide] of [['crest', CRESTS, 6], ['scarf', SCARVES, 5], ['vapour', VAPOURS, 5], ['banner', BANNERS, 5], ['colour', [null, ...COLORS], 5]]) assert.ok(list.length <= wide * 2, part);
});

test('every trail, tint and length has a picture of its own, in the colours it is worn in', () => {
  const who = { look: cleanLook(), color: 1 };
  for (const [list, art] of [[TRAILS, trailArt], [TINTS, inkArt], [REACHES, reachArt]]) {
    const drawn = list.map(({ id }) => art(id, who));
    assert.equal(new Set(drawn).size, list.length);
    for (const html of drawn) assert.doesNotMatch(html, /NaN|undefined| id=|url\(/, html);
  }
  assert.ok(TRAILS.length <= 10 && TINTS.length <= 10, 'two lines of five');
  const own = trailArt('silk', who), jade = trailArt('silk', { ...who, look: cleanLook({ duo: false }) }), gold = trailArt('silk', { ...who, look: cleanLook({ tint: 'gold' }) });
  assert.equal(new Set([own, jade, gold]).size, 3);
  assert.ok(trailArt('silk', { ...who, color: 99 }).startsWith('<svg'), 'a colour from nowhere is the first one');
});
