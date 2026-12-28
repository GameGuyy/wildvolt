// What goes into a game's file: the code between marks only when the game uses it, and no mark that the build has lost.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { transform } from 'esbuild';
import { lostMarks } from '../build/page.mjs';
import { countMarks, fillPage, onlyUsed } from '../fill.mjs';

const TABLE = 'x={"[shape:car":0,car:1,"]shape:car":0,"[shape:parts":0,parts:2,"]shape:parts":0}';
const FILES = '/*! [shape:car */var a=1;/*! ]shape:car *//*! [shape:parts */var b=2;/*! ]shape:parts */';
const shapes = (...ways) => ({ shape: new Set(ways) });

test('every way of a kind that the game uses is kept, and only those', () => {
  assert.equal(onlyUsed(TABLE, {}, shapes('car')), 'x={car:1,}');
  assert.equal(onlyUsed(TABLE, {}, shapes('car', 'parts')), 'x={car:1,parts:2,}');
  assert.equal(onlyUsed(FILES, {}, shapes('parts')), 'var b=2;');
  assert.equal(onlyUsed(FILES, {}, shapes()), '');
  assert.equal(fillPage(TABLE, 'A', { game: {} }, { uses: shapes('parts') }), 'x={parts:2,}');
});

test('a kind of which nobody says whether a game uses it is an error', () => {
  assert.throws(() => onlyUsed(TABLE, {}), /\[shape:car/);
  assert.throws(() => onlyUsed(FILES, {}, { move: new Set() }), /\[shape:car/);
});

test('a piece in another goes too, and a mark that stays is an error', () => {
  const game = (rule, coins) => ({ rule: new Set(rule), coins: new Set(coins) });
  const file = (piece, code) => `/*! [${piece} */${code}/*! ]${piece} */`;
  const entry = (piece, code) => `"[${piece}":0,${code}"]${piece}":0,`;
  for (const outer of [file, entry]) for (const inner of [file, entry]) {
    const text = outer('coins:on', `A;${inner('rule:out', 'B;')}C;`);
    assert.deepEqual([onlyUsed(text, {}, game([], ['on'])), onlyUsed(text, {}, game(['out'], ['on'])), onlyUsed(text, {}, game(['out'], []))], ['A;C;', 'A;B;C;', '']);
  }
  for (const text of ['/*! [rule:out */A;B;', 'x={"[rule:out":0,a:1}', 'A;/*! ]rule:out */', file('rule:out', `A;${file('rule:out', 'B;')}C;`)]) {
    for (const rules of [[], ['out']]) assert.throws(() => onlyUsed(text, {}, game(rules, [])), /The mark [[\]]rule:out has no other end/, text);
  }
  // Even where the piece around it is cut.
  assert.throws(() => onlyUsed(file('coins:on', file('zzz:out', 'B;')), {}, game([], [])), /marked \[zzz:out/);
});

test('a way that is code of its own and has none is an error, not a game without it', () => {
  assert.throws(() => onlyUsed(TABLE, {}, shapes('car', 'boat'), ['shape']), /needs shape:boat, and no code/);
  assert.throws(() => fillPage(TABLE, 'A', { game: {} }, { uses: shapes('boat'), coded: ['shape'] }), /shape:boat/);
  assert.equal(onlyUsed(TABLE, {}, shapes('car'), ['shape']), 'x={car:1,}');
  assert.equal(onlyUsed(TABLE, {}, shapes('car', 'boat')), 'x={car:1,}', 'a kind that is not listed may have ways without any');
});

test('marks are found lost where the build drops them, and kept where they may stand', async () => {
  const lost = async (text) => lostMarks([text], (await transform(text, { minify: true, legalComments: 'inline' })).code);
  assert.deepEqual(await lost("console.log({\n  '[move:skid': 0,\n  skid() {},\n  ']move:skid': 0,\n});"), []);
  assert.deepEqual(await lost('/*! [move:skid */\nexport function skid() { console.log(1); }\n/*! ]move:skid */'), []);
  assert.deepEqual(await lost('export function step(a) {\n  /*! [move:skid */\n  if (a.skid) console.log(a);\n  /*! ]move:skid */\n}'), []);
  assert.deepEqual(await lost("export function step(a) {\n  switch (a) {\n    /*! [move:skid */\n    case 'skid': console.log(a); break;\n    /*! ]move:skid */\n    default:\n  }\n}"), ['[move:skid, 0 of 1', ']move:skid, 0 of 1']);
  assert.deepEqual(await lost('export class Car {\n  /*! [move:skid */\n  skid() { console.log(this); }\n  /*! ]move:skid */\n}'), ['[move:skid, 0 of 1', ']move:skid, 0 of 1']);
  assert.deepEqual(countMarks(TABLE + TABLE)['[shape:car'], 2);
});
