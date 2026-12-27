import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOK, MUSIC, Reader, compileWith, fill, fillOrUsual, findLines, name, named, namedBlocks, number, onlyBlock, readBlocks } from '../lang.mjs';

// A language of a few words, with a list of its own inside a block, as a section would write one.
const FIELDS = { game: { first: name('room') }, room: { look: name('look', 'Plain'), size: number(2, 9, 4) }, look: LOOK, music: MUSIC };
const LANGUAGE = { fields: FIELDS, nameless: ['music'], example: 'room "Hall" { ... }' };

class RoomReader extends Reader {
  extras(type) { return type === 'room' ? { doors: [] } : {}; }

  ownWords(into) { return into.doors ? ['door'] : []; }

  own(into) {
    if (!into.doors || this.now.value !== 'door') return false;
    const { line } = this.take();
    into.doors.push({ line, to: this.take().value });
    return true;
  }
}

function assemble(blocks, reportIn, fine) {
  const game = onlyBlock(blocks, 'game', reportIn);
  const rooms = namedBlocks(blocks, 'room', { plural: 'rooms', most: 4, make: (block, report) => ({ name: block.name, ...fill(block, FIELDS.room, report), doors: block.doors.map(({ to }) => to) }) }, reportIn);
  const first = game && named(rooms, 'room', game.values.first, game, 'first', reportIn);
  const music = fillOrUsual(blocks.find(({ type }) => type === 'music'), FIELDS.music, () => {});
  return { first: first?.value.name, rooms: rooms.map(({ value }) => value), music, wasFine: fine() };
}
const compile = (files, how) => compileWith(files, RoomReader, LANGUAGE, assemble, how);
const files = (texts) => Object.entries(texts).map(([file, text]) => ({ name: `${file}.wv`, text }));
const GOOD = { game: 'game "House" { first: Hall }', rooms: 'room "Hall" {\n  size: 5\n  door Cellar\n  door Attic\n}\nroom Cellar { }' };

test('a section gets its blocks, its own words and the usual values', () => {
  const { game, problems } = compile(files(GOOD));
  assert.deepEqual(problems, []);
  assert.deepEqual(game.rooms, [{ name: 'Hall', look: 'Plain', size: 5, doors: ['Cellar', 'Attic'] }, { name: 'Cellar', look: 'Plain', size: 4, doors: [] }]);
  assert.deepEqual([game.first, game.wasFine, game.music], ['Hall', true, { mood: 'driving', tempo: 124, key: 'd_minor', volume: 1 }]);
});

test('mistakes name the words of the section and nothing of another', () => {
  const said = (text) => compile(files({ ...GOOD, more: text })).problems.map(({ line, text: words }) => `${line} ${words}`);
  assert.deepEqual(said('romo "X" { }'), ['1 "romo" does not start a block. Did you mean room?']);
  assert.deepEqual(said('7'), ['1 Expected a block such as room "Hall" { ... } but found 7.']);
  assert.deepEqual(said('room "X" {\n doro Hall }'), ['2 "doro" is not known in room "X". Did you mean door?']);
  assert.deepEqual(said('look "X" { door Hall }'), ['1 "door" is not known in look "X". Use one of: time, weather, sky, horizon, sun, ground, glow, fog.']);
  assert.deepEqual(said('room "X" { size: 12 }'), ['1 size is 12 but must be from 2 to 9.']);
});

test('a problem says whether its file or only the whole game shows it', () => {
  const scopes = (texts) => compile(files(texts)).problems.map(({ file, scope }) => `${file} ${scope}`);
  assert.deepEqual(scopes({ ...GOOD, game: 'game "House" { first: Roof }' }), ['game.wv game']);
  assert.deepEqual(scopes({ ...GOOD, more: 'room "Hall" { }' }), ['more.wv game']);
  assert.deepEqual(scopes({ ...GOOD, more: 'room "X" { }\nroom "x" { size: 1 }' }).sort(), ['more.wv file', 'more.wv file']);
});

test('one file can be checked before the others are written', () => {
  const [game, rooms] = files(GOOD);
  assert.deepEqual(compile([game], { alone: true }).problems, []);
  assert.deepEqual(compile([rooms], { alone: true }).problems, []);
  assert.equal(compile([game]).problems[0].text, 'There is no room. Add at least one room block.');
  assert.deepEqual(compile([{ ...rooms, text: 'room "Hall" { size: 1 }' }], { alone: true }).problems.map(({ line, scope }) => [line, scope]), [[1, 'file']]);
});

test('places are found by name: a value, a block for a value left out, and nothing for a wrong name', () => {
  const lines = findLines(readBlocks(files(GOOD), RoomReader, LANGUAGE));
  assert.deepEqual(lines.at('room', 'Hall', 'size'), { file: 'rooms.wv', line: 2 });
  assert.deepEqual(lines.at('room', 'Cellar', 'size'), { file: 'rooms.wv', line: 6 });
  assert.deepEqual(lines.at('room', 'Roof', 'size'), { file: '', line: 0 });
  assert.deepEqual(lines.get('room', 'Hall').doors.map(({ line }) => line), [3, 4]);
});

test('a flood of mistakes is cut short and says so, and an error is never hidden behind warnings', () => {
  const many = compile(files({ ...GOOD, more: 'zzz\n'.repeat(60) })).problems;
  assert.equal(many.length, 41);
  assert.match(many.at(-1).text, /^\d+ more problems are not shown\.$/);
  const warned = compileWith([], RoomReader, LANGUAGE, (blocks, report) => {
    for (let i = 0; i < 50; i++) report('a.wv', 1, 'small', 'warn');
    report('a.wv', 2, 'large');
    return {};
  });
  assert.equal(warned.game, null);
  assert.ok(warned.problems.some(({ text }) => text === 'large'));
});
