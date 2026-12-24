import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Profile } from '../src/game/profile.js';
import { cleanLook } from '../src/net/looks.js';
import { COLORS, cleanName } from '../src/net/protocol.js';

const storage = (racer) => {
  const kept = racer === undefined ? {} : { 'soar.racer': racer };
  return { kept, getItem: (key) => kept[key] ?? null, setItem: (key, value) => { kept[key] = value; } };
};
const stored = (at) => JSON.parse(at.kept['soar.racer']);

test('a first visit makes up a name and a colour that a race accepts', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) {
    const { name, color, look, hooked } = new Profile(storage());
    assert.match(name, /^\p{L}+ \p{L}+$/u);
    assert.equal(cleanName(name), name);
    assert.ok(COLORS.some(({ id }) => id === color));
    assert.deepEqual([look, hooked], [cleanLook(), 0]);
    seen.add(name);
  }
  assert.ok(seen.size > 20);
});

test('a made-up name leaves room for the one from the old address', () => {
  // src/game/moved.js only fills an empty place, and may get its answer on a later visit.
  const at = storage(), profile = new Profile(at);
  profile.refresh();
  profile.turn(null);
  assert.deepEqual(at.kept, {});
  profile.change({ hooked: 1 });
  assert.deepEqual([stored(at).name, new Profile(at).name], [profile.name, profile.name], 'once there is something to keep, the name stays too');
});

test('a profile from before looks and accounts reads in', () => {
  const profile = new Profile(storage('{"hooked":4,"name":"Ana","color":6}'));
  assert.deepEqual([profile.name, profile.color, profile.hooked, profile.look], ['Ana', 6, 4, cleanLook()]);
  profile.change({ look: { skin: 'frost' } });
  assert.deepEqual([profile.name, profile.hooked, profile.look.skin], ['Ana', 4, 'frost']);
});

test('broken storage gives a usable profile', () => {
  for (const racer of ['', 'null', '7', '[]', '{', '{"name":"<>","color":99,"look":5,"hooked":"many"}']) {
    const { name, color, look, hooked } = new Profile(storage(racer));
    assert.ok(name && COLORS[color], racer);
    assert.deepEqual([look, hooked], [cleanLook(), 0], racer);
  }
});

test('races flown home are counted for each map, on this device only', () => {
  const at = storage('{"name":"Ana","color":1}'), profile = new Profile(at);
  profile.tour(12); profile.tour(12); profile.tour(5);
  assert.deepEqual(new Profile(at).toured, { 12: 2, 5: 1 });
  assert.deepEqual(Object.keys(profile.wire), ['name', 'color', 'look'], 'nobody else hears of it');
  for (const toured of ['3', '"x"', 'null']) assert.deepEqual(new Profile(storage(`{"toured":${toured}}`)).toured, {});
});

test('a change is cleaned, kept and told once', () => {
  const at = storage('{"hooked":2,"name":"Ana","color":1}'), profile = new Profile(at), heard = [];
  profile.listen(() => heard.push(profile.wire));
  profile.change({ name: '  Ana <b>Maria</b> the Third ', color: 3 });
  assert.equal(profile.name, cleanName('  Ana <b>Maria</b> the Third '));
  assert.equal(heard.length, 1);
  assert.deepEqual(heard[0], { name: profile.name, color: 3, look: cleanLook() }, 'a race hears name, colour and look, and no lessons');
  const { name } = profile;
  profile.change({ name: '???', color: 42, look: 'red' });
  profile.change({ name, color: 3 });
  assert.deepEqual([profile.name, profile.color, heard.length], [name, 3, 1], 'nonsense and repeats change nothing');
  profile.change({ hooked: 3 });
  assert.deepEqual([profile.hooked, heard.length], [3, 1], 'a lesson is nobody else’s business');
  assert.deepEqual([stored(at).name, stored(at).color, stored(at).hooked], [name, 3, 3]);
});

test('two tabs can change different things', () => {
  const at = storage('{"name":"Ana","color":1}'), one = new Profile(at), two = new Profile(at);
  one.change({ name: 'Bea' });
  two.change({ name: 'Ana', color: 5 });
  assert.deepEqual([two.name, new Profile(at).name, new Profile(at).color], ['Bea', 'Bea', 5]);
});

test('without storage the profile lasts as long as the page', () => {
  const profile = new Profile(null);
  profile.change({ name: 'Ana', hooked: 1 });
  profile.change({ color: 2 });
  assert.deepEqual([profile.name, profile.color, profile.hooked], ['Ana', 2, 1]);
});
