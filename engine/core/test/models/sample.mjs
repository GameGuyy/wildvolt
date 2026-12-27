// The runner and the dog that the tests and the test page use, compiled, and small helpers over the language.
import { readFile } from 'node:fs/promises';
import { compileModels } from '../../models/lang.mjs';
import '../../models/person/index.mjs';
import '../../models/beasts/index.mjs';

export const compile = (text) => compileModels([{ name: 'a.wv', text }]);
export const told = (text) => compile(text).problems.map((p) => p.text).join('\n');
const { game, problems } = compile(await readFile(new URL('runner.wv', import.meta.url), 'utf8'));
if (!game) throw new Error(problems.map((p) => `${p.line}: ${p.text}`).join('\n'));
export const models = game;
