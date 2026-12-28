// Somebody who makes mistakes plays round one of every size of game, eight times. The kit's own table shows three of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newPerson, playOn, sumUp } from '../kit/person.mjs';
import { raceOnce } from '../kit/playtest.mjs';
import { starter } from '../kit/starter.mjs';
import { compile } from '../rules/lang.mjs';
import { files } from './sample.mjs';
import { SIZES } from './sizes.mjs';

const PEOPLE = 8;
for (const [name, source] of [['the sample', files], ['the starter', starter('My Game')], ...Object.entries(SIZES)]) {
  test(`${name}: a person who makes mistakes comes through round one`, () => {
    const { game } = compile(source);
    const all = Array.from({ length: PEOPLE }, (_, i) => {
      const person = newPerson(i + 1);
      while (!person.over) playOn(game, person, raceOnce);
      return sumUp(person);
    });
    const text = `${name}\n${all.map((one) => JSON.stringify(one)).join('\n')}`;
    if (process.env.TELL) console.log(text);
    assert.ok(all.every(({ stuck }) => !stuck), text);
    assert.ok(all.every(({ finishes, row }) => finishes <= 2 * game.races.length + 1 && row <= 2), text);
    if (name === 'the sample') assert.ok(all.every(({ finishes }) => finishes <= 15), text);
  });
}

test('a player who drives well has a race too: some first places are lost, but never two stars in a row', () => {
  const { game } = compile(files);
  const races = Array.from({ length: 16 }, (_, i) => {
    const player = newPerson(i + 1);
    while (!player.over) playOn(game, player, (one, index, how) => raceOnce(one, index, { ...how, style: 'careful' }));
    return player.rows;
  });
  const places = races.flat().map(({ place }) => place);
  const lost = places.filter((place) => place !== 1).length / places.length;
  const text = `${lost}\n${races.map((rows) => rows.map(({ place }) => place).join(' ')).join('\n')}`;
  if (process.env.TELL) console.log(text);
  assert.ok(lost >= 0.1 && lost <= 0.3, text);
  assert.ok(races.every((rows) => rows.every(({ place }, i) => place <= 3 || i === rows.length - 1 || rows[i + 1].place <= 3)), text);
});

test('a person is plain data and goes on where another command stopped', () => {
  const { game } = compile(SIZES['five cars and three races']);
  const through = newPerson(3);
  let cut = newPerson(3);
  while (!through.over) {
    playOn(game, through, raceOnce);
    playOn(game, cut, raceOnce);
    cut = JSON.parse(JSON.stringify(cut));
  }
  assert.deepEqual(cut, JSON.parse(JSON.stringify(through)));
});
