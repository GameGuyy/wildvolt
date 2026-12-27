// A project made before there were rewards plays, and is spoken of, exactly as it was. `npm test` builds the section first.
import test from 'node:test';
import assert from 'node:assert/strict';
import section from '../../../dist/racing.section.mjs';
import { expected, racesOf, repliesOf } from './old/old.mjs';

const before = expected();
const now = repliesOf(section);

test('an old project compiles to the same game', () => assert.deepEqual(now.game, before.game));

test('an old project gets the same replies, word for word', () => {
  for (const key of ['problems', 'about', 'told', 'judged']) assert.deepEqual(now[key], before[key], key);
});

test('every race of an old project has the same fingerprints', () => assert.deepEqual(racesOf(now.game), before.races));
