// The model language: free parts and how much they may cost. They are not offered yet, so unready.mjs is needed here.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import '../index.mjs';
import { compileModels } from '../../core/models/lang.mjs';
import { MOST_TRIANGLES, buildModel } from '../../core/models/build.mjs';
import { PARTS } from '../../core/models/parts.mjs';

const compile = (text) => compileModels([{ name: 'a.wv', text }]);
const told = (text) => compile(text).problems.map((p) => p.text).join('\n');
const FREE = {
  box: 'size: 1 1 1', cushion: 'size: 1 0.4 1', ball: 'size: 1 1 1', cylinder: 'radius: 0.2, height: 1', lathe: 'line: 0.2 0  0.4 0.3  0.1 0.8, smooth: yes',
  tube: 'path: 0 0 0  0 0.5 0.1  0.3 0.9 0, radius: 0.1 0.05', plate: 'outline: -0.5 0  0.5 0  0 0.8, thick: 0.05', ring: 'radius: 0.5, bar: 0.05',
  blade: 'path: 0 0 0  0 0.9 0, width: 0.1, thick: 0.02', blob: 'balls: 0 0 0 0.3  0.2 0.3 0 0.2',
};

test('every kind of free part can be written, compiled and built', () => {
  assert.deepEqual([...Object.keys(FREE), 'point', 'piece'].sort(), Object.keys(PARTS).sort());
  for (const [type, lines] of Object.entries(FREE)) {
    const { models, problems } = compile(`model "M" {\n  ${type} "a" { ${lines} }\n}`);
    assert.deepEqual(problems, [], type);
    const { triangles, mesh, rig } = buildModel(models.M);
    assert.ok(triangles > 3 && triangles <= MOST_TRIANGLES[0], `${type}: ${triangles}`); assert.ok(mesh.positions.every(Number.isFinite), type); assert.ok(rig.points.a_end, type);
  }
  const { models,
    problems } = compile('model "Pot" { lathe "a" { line: 0.2 0  0.3 0.4 }, point "top" { on: a_end } }\nmodel "Two" { piece "p" { model: "Pot", scale: 2 }, box "b" { on: p_end, size: 1 1 1 } }');
  assert.deepEqual(problems, []); assert.ok(buildModel(models.Two).triangles > buildModel(models.Pot).triangles);
});

test('a part that sits on nothing is told with its own line', () => {
  const { problems } = compile('model "M" {\n  lathe "a" { line: 0.2 0  0.3 0.4 }\n  box "b" { size: 1 1 1, on: tpo }\n}');
  assert.equal(problems.length, 1); assert.equal(problems[0].line, 3); assert.match(problems[0].text, /no such point/);
});

test('parts that would hold up a phone are refused quickly, with a line and what to do', () => {
  const path = (k) => Array.from({ length: 30 }, (_, i) => `${i % 3} ${i} ${k}`).join('  ');
  const tubes = Array.from({ length: 6 }, (_, k) => `tube "t${k}" { path: ${path(k)}, radius: 0.1, copies: 40, step: 1 0 0 }`).join('\n');
  const balls = Array.from({ length: 24 }, (_, i) => `${i % 3} ${Math.floor(i / 3) % 3} ${Math.floor(i / 9)} 0.7`).join('  ');
  const blobs = Array.from({ length: 10 }, (_, k) => `blob "b${k}" { fine: 1, balls: ${balls} }`).join('\n');
  const nested = `model "In" {\n${tubes.split('\n')[0].replace('40', '20')}\n}\nmodel "Out" {\npiece "p" { model: "In", copies: 8, step: 9 0 0 }\n}`;
  for (const [text, line] of [[`model "M" {\n${tubes}\n}`, 2], [`model "M" {\n${blobs}\n}`, 2], [nested, 2]]) {
    const from = performance.now(); const { problems } = compile(text);
    assert.ok(performance.now() - from < 1000, `${performance.now() - from} ms`);
    assert.equal(problems[0].line, line); assert.match(problems[0].text, /triangles.*fewer copies or points/);
  }
});

test('the dearest model that is let through still builds in good time', () => {
  const tube = 'tube "t" { path: 0 0 0  1 1 0  0 2 0  1 3 0  0 4 0, radius: 0.1, copies: COPIES, step: 1.5 0 0 }';
  let last = null;
  for (let n = 4; n <= 40; n += 4) { const made = compile(`model "M" {\n${tube.replace('COPIES', n)}\n${tube.replace('"t"', '"u"').replace('COPIES', n)}\n}`); if (made.models) last = made.models.M; }
  const from = performance.now(); assert.ok(buildModel(last).triangles <= MOST_TRIANGLES[0]); assert.ok(performance.now() - from < 1500, `${performance.now() - from} ms`);
});

test('a tube whose points all lie in one place is told, not drawn as nothing', () => {
  assert.match(told('model "M" { tube "t" { path: 1 1 1  1 1 1, radius: 0.1 } }'), /one place/);
  assert.match(told('model "M" { blade "t" { path: 1 1 1  1 1 1, width: 0.1, thick: 0.1 } }'), /one place/);
});
