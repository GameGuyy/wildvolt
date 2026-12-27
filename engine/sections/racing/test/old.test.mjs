// A project made before there were rewards plays, and is spoken of, exactly as it was. `npm test` builds the section first.
import test from 'node:test';
import assert from 'node:assert/strict';
import section from '../../../dist/racing.section.mjs';
import { TEXTS } from '../../../core/ui/texts.mjs';
import { WORDS } from '../ui/words.mjs';
import { expected, racesOf, repliesOf } from './old/old.mjs';

const before = expected();
const now = repliesOf(section);

test('an old project compiles to the same game, and what is new in it is all as usual', () => {
  const { style, screens, words, controls, feel, sound, ...rest } = now.game;
  const { volume, ...music } = rest.music;
  assert.deepEqual([volume, sound], [1, { volume: 1 }]);
  assert.deepEqual({ ...rest, music }, before.game);
  assert.equal(style.base, 'street');
  assert.ok(Object.values(screens).every(({ places }) => !Object.keys(places).length));
  assert.deepEqual(words, Object.fromEntries(Object.keys({ ...TEXTS, ...WORDS }).map((key) => [key, words[key]])));
  assert.deepEqual(controls, { steer: 'buttons', buttons: 'M', buttons_see: 0.5, left_handed: false });
  assert.ok(Object.entries(feel).every(([key, much]) => much === (key === 'confetti' ? 0 : 0.5)));
});

test('an old project gets the same replies, word for word', () => {
  for (const key of ['problems', 'about', 'told', 'judged']) assert.deepEqual(now[key], before[key], key);
});

test('every race of an old project has the same fingerprints', () => assert.deepEqual(racesOf(now.game), before.races));
