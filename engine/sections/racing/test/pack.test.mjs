// What the file of a racing game holds: each piece of code that not every game needs, how large it is, and that a game
// gets what it uses and nothing else. `npm test` builds the page first, with all of them in it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build, transform } from 'esbuild';
import { page } from '../../../dist/racing.page.mjs';
import { onlyUsed } from '../../../core/fill.mjs';
import { buildGame } from '../page.mjs';
import { compile } from '../rules/lang.mjs';
import { CODED, madeOf, uses } from '../uses.mjs';
import { files as oldFiles } from './old/old.mjs';
import { game as sample } from './sample.mjs';

const old = compile(oldFiles).game;
const OPEN = /\/\*! \[(\w+:\w+) \*\/|"\[(\w+:\w+)":0,/g;

/** The code between marks, piece by piece: { '[shape:car': bytes }. */
function piecesOf(text) {
  const sizes = {};
  for (const { index, 0: mark, 1: file, 2: entry } of text.matchAll(OPEN)) {
    const from = index + mark.length;
    const to = text.indexOf(file ? `/*! ]${file} */` : `"]${entry}":0`, from);
    assert.ok(to > from, `${mark} is closed`);
    sizes[file ?? entry] = (sizes[file ?? entry] ?? 0) + Buffer.byteLength(text.slice(from, to));
  }
  return sizes;
}

/** The pieces that are left for a game, by a sign that is put behind each mark. */
const keptOf = (game) => [...new Set([...onlyUsed(page.replace(OPEN, (mark, file, entry) => `${mark}<<${file ?? entry}>>`), game, uses(game)).matchAll(/<<(\w+:\w+)>>/g)].map(([, piece]) => piece))].sort();

/** What the style and the screens choose has its own tests. */
const LOOKS = /^(surface|icons|letters|motion|taps|start|pause|menu|finish):/;
const own = (pieces) => pieces.filter((piece) => !LOOKS.test(piece));

test('each piece of code that not every game needs, with its bytes', (t) => {
  const sizes = piecesOf(page);
  for (const [piece, bytes] of Object.entries(sizes).sort((a, b) => b[1] - a[1])) t.diagnostic(`${String(bytes).padStart(6)} ${piece}`);
  assert.deepEqual(own(Object.keys(sizes)).sort(), ['coins:off', 'coins:on', ...['band', 'clock', 'end', 'measure', 'out', 'par', 'rank', 'score', 'sides', 'start', 'unranked'].map((rule) => `rule:${rule}`), 'shape:car']);
  assert.ok(sizes['shape:car'] > 20_000, 'the bodies, their picture and their shader');
});

test('a plain game of cars gets these pieces, and one with rewards those of rewards too', () => {
  assert.deepEqual(keptOf(old), ['coins:off', 'finish:side', 'icons:line', 'letters:narrow', 'menu:sides', 'motion:snap', 'pause:side', 'shape:car', 'start:poster', 'surface:glass']);
  assert.deepEqual(own(keptOf(sample)), ['coins:on', 'shape:car']);
  for (const game of [old, sample]) assert.doesNotMatch(onlyUsed(page, game, uses(game)), /["*!\s][[\]]\w+:\w+(":0| \*\/)/);
});

test('what only the kit reads of a race is not in the game', () => {
  const judged = buildGame({ ...old, races: old.races.map((race) => ({ ...race, judge: { time: [10, 30] } })) }, { gameId: 'x', version: 1 });
  assert.equal(judged, buildGame(old, { gameId: 'x', version: 1 }));
});

test('what a game uses is read from its data', () => {
  const said = (game) => Object.fromEntries(Object.entries(uses(game)).map(([kind, ways]) => [kind, [...ways]]));
  assert.deepEqual(said(old), { coins: ['off'], shape: ['car'], move: [], rule: [], thing: [], make: [] });
  const game = {
    cars: [{}, { parts: {}, ride: { skid: 0.8, jump: 0, wide: 1 } }], tracks: [{}, { fresh: true }], rewards: {},
    races: [{}, { rules: { out: [], things: [{ kind: 'gate' }, { kind: 'cone' }, { kind: 'gate' }] } }],
  };
  assert.deepEqual(said(game), { coins: ['on'], shape: ['car', 'parts'], move: ['skid'], rule: ['out', 'things'], thing: ['gate', 'cone'], make: ['tracks'] });
  const measured = (of) => [...uses({ ...old, races: [{ rules: { clock: {} }, measure: { of } }] }).rule];
  assert.deepEqual([measured('time'), measured('dist')], [['clock'], ['clock', 'measure']], 'and what is measured in no time');
  const cards = (race) => uses({ ...old, races: [{ rivals: 5, ...race }] }).rule.has('unranked');
  assert.deepEqual([{}, { rules: { end: [{ when: 'time', at: 9, gives: 'rank' }] } }].map(cards), [false, false]);
  assert.deepEqual([{ rivals: 0 }, { rules: { par: {} } }, { rules: { sides: {} } }, { rules: { end: [{ when: 'out', gives: 'lose' }] } }].map(cards), [true, true, true, true], 'its card may speak of no place');
  assert.equal(madeOf(game.cars[1]), 'parts');
});

test('a game that needs a vehicle, a move or a thing that nobody has built is not packed', () => {
  const pack = (change) => buildGame({ ...old, ...change }, { gameId: 'x', version: 1 });
  const cars = (more) => ({ cars: old.cars.map((car, i) => (i ? car : { ...car, ...more })) });
  assert.throws(() => pack(cars({ parts: {} })), /needs shape:parts, and no code/);
  assert.throws(() => pack(cars({ ride: { jump: 5 } })), /needs move:jump/);
  assert.throws(() => pack({ races: [{ ...old.races[0], rules: { things: [{ kind: 'gate' }] } }] }), /needs thing:gate/);
  assert.throws(() => pack({ tracks: old.tracks.map((track) => ({ ...track, fresh: true })) }), /needs make:tracks/);
  assert.ok(CODED.every((kind) => uses(old)[kind]));
});

/** The page as it is built, before names get short. */
async function longPage() {
  const main = fileURLToPath(new URL('../page/main.js', import.meta.url));
  const { outputFiles: [{ text }] } = await build({ entryPoints: [main], bundle: true, write: false, format: 'iife', target: 'es2022', legalComments: 'inline', dropLabels: ['KIT'] });
  return text;
}

test('without a piece of the rules no name of it is asked for, alone or with others', async () => {
  const text = await longPage();
  const rules = [...new Set([...text.matchAll(/\[rule:(\w+)/g)].map(([, way]) => way))];
  assert.ok(rules.length >= 9);
  const cutBy = (gone) => {
    const code = [];
    const kept = (all, way, piece) => { if (!gone.includes(way)) return all.replace(piece, () => cut(piece)); code.push(piece); return ''; };
    const cut = (part) => part.replace(/\/\*! \[rule:(\w+) \*\/([^]*?)\/\*! \]rule:\1 \*\//g, kept).replace(/"\[rule:(\w+)": 0,([^]*?)"\]rule:\1": 0,?/g, kept);
    return { left: cut(text), code: code.join('\n') };
  };
  const lost = async (gone) => {
    const { left, code } = cutBy(gone);
    const names = [...new Set([...code.matchAll(/^\s*(?:var|let|const|function|class) (\w+)/gm)].map(([, name]) => name))];
    // Only a name that nothing declares any more is replaced.
    const { code: out } = await transform(left, { define: Object.fromEntries(names.map((name) => [name, `GONE_${name}`])) });
    return [names.length, [...new Set(out.match(/GONE_\w+/g))]];
  };
  for (const gone of [...rules.map((way) => [way]), rules, ...rules.map((way) => rules.filter((one) => one !== way))]) {
    const [names, asked] = await lost(gone);
    assert.deepEqual(asked, [], gone.join());
    if (gone === rules) assert.ok(names > 8, `${names} names looked for`);
  }
});

test('without the bodies of cars no name of theirs is asked for: a game without a car starts', async () => {
  const text = await longPage();
  const cut = [];
  const left = text.replace(/\/\*! \[shape:car \*\/([^]*?)\/\*! \]shape:car \*\//g, (_, code) => { cut.push(code); return ''; }).replace(/"\[shape:car": 0,[^]*?"\]shape:car": 0,?/g, '');
  assert.equal(cut.length, 1);
  const names = [...cut[0].matchAll(/^ {2}(?:var|function|class) (\w+)/gm)].map(([, name]) => name);
  assert.ok(names.includes('carShape') && names.includes('CAR') && names.length > 40, `${names}`);
  // Only a name that nothing declares any more is replaced.
  const asked = async (code) => (await transform(code, { define: Object.fromEntries(names.map((name) => [name, `GONE_${name}`])) })).code.match(/GONE_\w+/g);
  assert.equal(await asked(left), null);
  assert.deepEqual(await asked(text.replace(cut[0], '')), ['GONE_CAR'], 'the table, whose line goes with them');
});
