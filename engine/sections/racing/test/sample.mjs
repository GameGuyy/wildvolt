// The sample game, read once for a test file.
import { readFileSync, readdirSync } from 'node:fs';
import { compile } from '../rules/lang.mjs';

const folder = new URL('../sample/', import.meta.url);
export const files = readdirSync(folder).filter((name) => name.endsWith('.wv')).sort()
  .map((name) => ({ name, text: readFileSync(new URL(name, folder), 'utf8') }));

export const { game, problems } = compile(files);
