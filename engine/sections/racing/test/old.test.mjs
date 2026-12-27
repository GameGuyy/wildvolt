// A project made before there were rewards plays, and is spoken of, exactly as it was. `npm test` builds the section first.
import test from 'node:test';
import assert from 'node:assert/strict';
import section from '../../../dist/racing.section.mjs';
import { ownFields } from '../../../core/ui/words.mjs';
import { OURS } from '../ui/words.mjs';
import { expected, racesOf, repliesOf } from './old/old.mjs';

const before = expected();
const now = repliesOf(section);

test('an old project compiles to the same game, and what is new in it is all as usual', () => {
  const { style, screens, words, controls, feel, ...rest } = now.game;
  assert.deepEqual(rest, before.game);
  assert.equal(style.base, 'street');
  assert.ok(Object.values(screens).every(({ places }) => !Object.keys(places).length));
  assert.deepEqual(words, Object.fromEntries(Object.entries(ownFields(OURS).words).map(([key]) => [key, words[key]])));
  assert.deepEqual(controls, { steer: 'buttons', buttons: 'M', buttons_see: 0.5, left_handed: false });
  assert.ok(Object.values(feel).every((much) => much === 0.5));
});

test('an old project gets the same replies, word for word', () => {
  for (const key of ['problems', 'about', 'told', 'judged']) assert.deepEqual(now[key], before[key], key);
});

test('every race of an old project has the same fingerprints', () => assert.deepEqual(racesOf(now.game), before.races));
