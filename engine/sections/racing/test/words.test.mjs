// The block `words`: every word that a player reads can be the game's own, and none is ever cut off.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import section from '../../../dist/racing.section.mjs';
import { compile } from '../rules/lang.mjs';
import { placeScreen } from '../../../core/kit/screens.mjs';
import { walk } from '../../../core/ui/layout.mjs';
import { TEXTS, written } from '../../../core/ui/texts.mjs';
import { buildersOf, wordScreens } from '../kit/screens.mjs';
import { STYLES } from '../ui/styles.mjs';
import { WORDS } from '../ui/words.mjs';
import { files, game as sample } from './sample.mjs';

const withLines = (text) => [...files, { name: 'mine.wv', text }];
const made = (text) => compile(withLines(text));
const said = (text) => made(text).problems.map((one) => `${one.level} ${one.line} ${one.text}`);
const ALL = { ...TEXTS, ...WORDS };
const textsOf = (screen) => screen.placed.parts.flatMap((part) => [...walk(part.node)].filter(([node, above]) => node.text !== undefined && !node.hide && !above.some((box) => box.hide)).map(([node]) => node));
const everything = (game, longest) => [...Object.entries(buildersOf(game, longest)), ...wordScreens(game)];

test('racing says one word of the core in its own way, and each has room for its usual one', () => {
  assert.deepEqual(Object.keys(TEXTS).filter((key) => Object.hasOwn(WORDS, key)), ['testing']);
  for (const [key, [usual, most]] of Object.entries(ALL)) assert.ok(usual.replace(/\{\w+(:small)?\}/g, '000').length <= most, key);
});

test('a game says its own words, on every screen and in other words that name them', () => {
  const { game, problems } = made('words { race: "Go!", garage: "My cars", nitro: "BOOST", drift: Slide, lap: "Round" }');
  assert.deepEqual(problems, []);
  assert.equal(game.words.race, 'Go!');
  assert.equal(game.words.hint_drift, 'Hold Slide while you steer. It fills your BOOST.');
  assert.equal(game.words.perfect, 'Perfect BOOST!');
  assert.equal(sample.words.perfect, 'Perfect nitro!');
  const all = everything(game, false).flatMap(([name, build]) => textsOf(placeScreen(game, name, build, [800, 360]))).map(({ text }) => text);
  for (const text of ['Go!', 'My cars', 'BOOST', 'Slide']) assert.ok(all.includes(text), text);
  for (const text of ['Race', 'Garage', 'Nitro', 'Drift']) assert.ok(!all.includes(text), text);
});

test('no screen writes a word of its own', () => {
  const strange = { ...sample, words: Object.fromEntries(Object.keys(ALL).map((key) => [key, `§${key}`])) };
  const names = new Set([sample.title, ...sample.cars.map(({ name }) => name), ...sample.races.map(({ name }) => name), ...sample.tracks.map(({ name }) => name), 'S', 'M', 'L']);
  for (const base of Object.keys(STYLES)) {
    const { game } = made(`style { base: ${base} }`);
    for (const longest of [false, true]) {
      for (const [name, build] of everything({ ...strange, style: game.style, screens: game.screens }, longest)) {
        for (const { text } of textsOf(placeScreen({ ...strange, style: game.style, screens: game.screens }, name, build, [800, 360]))) {
          const left = String(text).split(/\u00a0| /).filter((one) => /\p{L}{2}/u.test(one) && !one.includes('§')).join(' ');
          assert.ok(!left || names.has(String(text)) || String(text).startsWith('§') || names.has(left), `${base} ${name}: ${text}`);
        }
      }
    }
  }
});

test('a word that is too long, empty, unknown or without quotes is told, and the game keeps the usual one', () => {
  assert.deepEqual(said('words {\n  race: "Start the very next race now"\n}'), ['warn 2 race has room for 8 letters and "Start the very next race now" has 28, so the game says "Race". Write a shorter one.']);
  assert.equal(made('words { race: "Start the very next race now" }').game.words.race, 'Race');
  assert.match(said('words { garege: "Cars" }')[0], /^error 1 "garege" is not known in words\. Did you mean garage\?/);
  assert.match(said('words { garage: My cars }')[0], /^error 1 Put quotes round the words, as in garage: "My cars"\./);
  assert.match(said('words { garage: 7 }')[0], /garage must be words in quotes, as in garage: "Garage", not 7/);
  assert.match(said('words { garage: " " }')[0], /garage has no letters/);
  assert.match(said('words { car_of: "{n} out of {many}" }')[0], /car_of cannot hold \{many\}\. It can hold \{n\} and \{all\}/);
  assert.match(said('words { race: Go }\nwords { race: Go }')[0], /There is already a words block/);
});

test('numbers and names stand where the word wants them', () => {
  assert.equal(written('Car {n} of {all}', { n: 2, all: 5 }), 'Car 2 of 5');
  assert.equal(written('{all}: {n}{n}', { n: 2, all: 5 }), '5: 22');
  assert.equal(written('Nothing', { n: 2 }), 'Nothing');
});

/** Letters of common width, with a space here and there where the usual word has one. */
function longest(key, [usual, most]) {
  const holes = (usual.match(/\{\w+(:small)?\}/g) ?? []).map((hole) => hole.replace(':small', ''));
  const from = usual.includes(' ') ? 'Seven routes and mended signs under a tall bridge near the northern harbour, and one more road' : `${key.slice(0, 5)}wegsnachhause`;
  let text = from.slice(0, most - holes.length * 4);
  if (text.endsWith(' ')) text = `${text.slice(0, -1)}s`;
  return [...holes, text].join(' ').trim();
}

test('with every word at its longest nothing is cut off, in any style, also on small phones', () => {
  const words = Object.entries(ALL).map(([key, of]) => `  ${key}: "${longest(key, of)}"`).join('\n');
  const cut = new Set();
  for (const base of Object.keys(STYLES)) {
    const { game, problems } = made(`style { base: ${base} }\nwords {\n${words}\n}`);
    assert.deepEqual(problems, []);
    for (const all of [false, true]) {
      for (const size of [[667, 320], [360, 640]]) {
        for (const [name, build] of everything(game, all)) {
          for (const node of textsOf(placeScreen(game, name, build, size))) {
            const key = Object.keys(ALL).find((one) => game.words[one] === node.text) ?? node.text;
            if (node.cut && !node.short) cut.add(`${key} on ${name} of ${base} ${size.join('x')}: ${node.said.join(' / ')}`);
          }
        }
      }
    }
  }
  assert.deepEqual([...cut], []);
});

test('a word that is still too wide is found with its line', () => {
  const text = 'words {\n  day: "Sun"\n  garage: "WWWWWWWWWWWWWW"\n}\nstyle { letters: wide }';
  const { findings } = section.screens(made(text).game, withLines(text));
  assert.ok(findings.every((one) => /cut off/.test(one.text)));
  for (const { text: found } of findings) assert.match(found, /-> "mine\.wv" line 3$/);
});
