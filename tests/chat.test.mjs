import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { CHAT } from '../src/net/protocol.js';
import { Lines } from '../src/ui/race/logic.js';
import { isEnter } from '../src/ui/steer.js';
import { browser, match, squad, tidy } from './page-kit.mjs';

afterEach(tidy);

test('in a custom lobby everybody reads what everybody says, the writer as well', () => {
  const b = browser(), ann = b.page('Ann'), ben = b.page('Ben', { color: 1 });
  ann.enter();
  ann.act('create');
  assert.equal(ann.screen, 'lobby');
  ann.type('anybody here?');
  assert.deepEqual(ann.chat, ['Ann: anybody here?'], 'also alone');
  assert.deepEqual(ann.sounds, [], 'my own line makes no sound');
  ben.enter(ann.room.code);
  assert.deepEqual([ben.screen, ben.chat, ben.sounds], ['lobby', ['Ann: anybody here?'], []], 'one line from before is history too');
  ben.type('  hi   Ann ');
  ann.type('RWASD 123456');
  assert.deepEqual(ann.chat, ['Ann: anybody here?', 'Ben: hi Ann', 'Ann: RWASD 123456']);
  assert.deepEqual(ben.chat, ann.chat);
  assert.deepEqual([ann.sounds, ben.sounds], [['uiMove'], ['uiMove']]);
});

test('the chat of a custom lobby goes on through the race and back into the lobby', () => {
  const b = browser(), ann = b.page('Ann'), ben = b.page('Ben');
  ann.enter();
  ann.act('create');
  ben.enter(ann.room.code);
  ann.type('ready?');
  ben.act('ready', { on: true });
  ann.act('start');
  for (const phase of ['draw', 'load']) { b.until(phase, () => ann.screen === phase); ben.type(`said in ${phase}`); b.pass(3000); }
  b.until('lobby again', () => ann.screen === 'lobby');
  ann.type('again?');
  const all = ['Ann: ready?', 'Ben: said in draw', 'Ben: said in load', 'Ann: again?'];
  assert.deepEqual([ann.chat, ben.chat], [all, all]);
});

test('in the lobby of Ranked everybody in the party reads what everybody says, the writer as well', () => {
  const b = browser(), [ann, ben] = squad(b, 'Ann', 'Ben');
  assert.deepEqual([ann.screen, ben.screen, ann.race.room, ben.party.members.length], ['party', 'party', null, 2]);
  ann.type('hello');
  ben.type('hi');
  assert.deepEqual([ann.chat, ben.chat], [['Ann: hello', 'Ben: hi'], ['Ann: hello', 'Ben: hi']]);
  assert.deepEqual([ann, ben].map((page) => page.sounds.filter((sound) => sound === 'uiMove').length), [1, 1], 'only a line of somebody else makes a sound');
  const cat = b.page('Cat', { account: 'Cat' });
  cat.rank(ann.party.code);
  assert.deepEqual([cat.chat, cat.sounds.includes('uiMove')], [ann.chat, false], 'whoever joins later reads it as well, without a sound');
  cat.type('me too');
  assert.deepEqual([ann.chat.at(-1), ben.chat.at(-1)], ['Cat: me too', 'Cat: me too']);
});

test('whoever types too fast gets the line back, in a custom lobby and in a party', () => {
  const b = browser(), ann = b.page('Ann'), [ben, cat] = squad(b, 'Ben', 'Cat');
  ann.enter();
  ann.act('create');
  for (const page of [ann, ben]) {
    for (let i = 0; i <= CHAT.burst; i++) page.type(`line ${i}`);
    assert.equal(page.chat.length, CHAT.burst);
    assert.deepEqual(page.hushed, [`line ${CHAT.burst}`]);
    b.pass(CHAT.windowMs + 1000);
    page.type('better now');
    assert.equal(page.chat.at(-1), `${page.name}: better now`);
  }
  assert.deepEqual([cat.chat, cat.hushed], [ben.chat, []], 'the others only see what was taken');
});

test('a party and its match have a chat each, and nothing gets from one into the other', () => {
  const b = browser(), [ann, ben, cat] = squad(b, 'Ann', 'Ben', 'Cat');
  for (const text of ['one', 'two', 'three']) ann.type(text);
  cat.act('leave');
  match(b, ann, ben);
  assert.deepEqual([ann.chat, ben.chat], [[], []], 'rivals do not read what the party said');
  ben.type('good luck');
  assert.deepEqual([ann.chat, ben.chat], [['Ben: good luck'], ['Ben: good luck']], 'its lines start at 1 again, and none is taken for an old one');
  cat.act('party-join', { code: ann.party.code });
  cat.type('I am back');
  assert.equal(ann.chat.length, 1, 'the race does not hear the lobby');
  ann.act('leave');
  assert.equal(ann.screen, 'party');
  assert.deepEqual(ann.chat, ['Ann: one', 'Ann: two', 'Ann: three', 'Cat: I am back'], 'all of it is there again');
  ann.type('that went wrong');
  assert.deepEqual([cat.chat.at(-1), ben.chat], ['Ann: that went wrong', ['Ben: good luck']]);
  ben.act('leave');
  assert.deepEqual(ben.chat, cat.chat);
});

test('a line that breaks in a match does not bring the chat of the party there', () => {
  const b = browser(), [ann, ben] = squad(b, 'Ann', 'Ben');
  for (const text of ['one', 'two', 'three']) ann.type(text);
  match(b, ann, ben);
  ben.type('hello rivals');
  ann.cut();
  assert.equal(ann.race.link.state, 'connecting');
  ben.type('where is Ann');
  b.pass(1000);
  assert.equal(ann.race.link.state, 'online');
  assert.ok(ann.race.room, 'still in the match');
  assert.deepEqual(ann.chat, ['Ben: hello rivals', 'Ben: where is Ann'], 'only what they missed');
  ben.type('there you are');
  assert.equal(ann.chat.at(-1), 'Ben: there you are', 'and what comes next is not taken for an old line');
});

test('a line that breaks in the lobby loses nothing that is written meanwhile', () => {
  const b = browser(), [ann, ben] = squad(b, 'Ann', 'Ben'), cat = b.page('Cat'), dan = b.page('Dan');
  cat.enter();
  cat.act('create');
  dan.enter(cat.room.code);
  for (const [writer, reader] of [[ann, ben], [cat, dan]]) {
    writer.type('first');
    writer.wire.live = false;      // it closes, and the page has not been told yet
    writer.type('the light goes out');
    writer.cut();
    writer.type('from the tunnel');
    reader.type('are you there?');
    assert.deepEqual(writer.chat, [`${writer.name}: first`]);
    b.pass(1000);
    const all = [`${writer.name}: first`, `${reader.name}: are you there?`, `${writer.name}: the light goes out`, `${writer.name}: from the tunnel`];
    assert.deepEqual([writer.chat, reader.chat], [all, all], 'nothing twice and nothing lost');
  }
});

test('a line that was on its way when we left is not taken for one of the next place', () => {
  const b = browser(), [ann, ben] = squad(b, 'Ann', 'Ben');
  match(b, ann, ben);
  ann.held = true;
  ben.type('to the match');
  ann.act('leave');
  assert.equal(ann.screen, 'party', 'the page goes ahead of the server');
  ann.held = false;
  b.flush();
  assert.deepEqual(ann.chat, []);
  const cat = b.page('Cat'), dan = b.page('Dan'), eve = b.page('Eve');
  cat.enter(); cat.act('create');
  dan.enter(cat.room.code);
  eve.enter(); eve.act('create');
  dan.held = true;
  cat.type('to the old lobby');
  dan.act('join', { code: eve.room.code });
  dan.held = false;
  b.flush();
  assert.equal(dan.room.code, eve.room.code);
  assert.deepEqual(dan.chat, []);
  eve.type('welcome');
  assert.deepEqual(dan.chat, ['Eve: welcome']);
});

test('the numbers of the lines tell what is new, and what was said before you came is quiet', () => {
  const lines = new Lines(), line = (n) => ({ n }), numbers = ({ fresh, quiet }) => [fresh.map((l) => l.n), quiet];
  assert.deepEqual(numbers(lines.take([line(1)])), [[1], false], 'the first word in an empty lobby is news');
  assert.deepEqual(numbers(lines.take([line(1), line(2), line(3)], true)), [[2, 3], false], 'after a break, what I missed is news too');
  assert.deepEqual(numbers(lines.take([line(2)])), [[], false]);
  lines.reset();
  assert.deepEqual(numbers(lines.take([line(1)], true)), [[1], true]);
  lines.reset();
  assert.deepEqual(numbers(lines.take([line(7), line(8)])), [[7, 8], true]);
});

test('Enter is Enter on every keyboard', () => {
  for (const key of [{ code: 'Enter', key: 'Enter' }, { code: 'NumpadEnter', key: 'Enter' }, { code: '', key: 'Enter' }]) assert.equal(isEnter(key), true);
  for (const key of [{ code: 'KeyE', key: 'e' }, { code: 'Space', key: ' ' }, { code: '', key: 'Unidentified' }]) assert.equal(isEnter(key), false);
});
