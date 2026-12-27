// The game's source files as text, with limits that hold before anything goes through them.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { sourceFiles } from '../../../phase0/kit/lib/standin.mjs';

export const MAX_FILES = 40;
const MAX_FILE = 200_000;
/** All files together. A hand-written game is far below this, and nothing below it is slow to read. */
const MAX_ALL = 600_000;

/** Names that are safe to print and to write everywhere. */
export const isPlainName = (name) => /^[A-Za-z0-9_][\w.-]{0,59}\.kl$/i.test(name);

/** Why these files, a map from name to size, cannot be taken, or null. */
export function whyNot(sizes) {
  if (sizes.size > MAX_FILES) return `it has more than ${MAX_FILES} source files`;
  let all = 0;
  for (const [name, size] of sizes) {
    if (!isPlainName(name)) return `${JSON.stringify(name.slice(0, 80))} is not a plain name for a source file. Use letters, numbers, - and _, as in tracks.kl`;
    if (size > MAX_FILE) return `${JSON.stringify(name)} is larger than ${MAX_FILE / 1000} KB`;
    all += size;
  }
  return all > MAX_ALL ? `its source files are larger than ${MAX_ALL / 1000} KB together` : null;
}

/** The project's source files: { name, text }[]. */
export function readFiles(dir) {
  const names = sourceFiles(dir);
  const place = join(dir, 'src');
  const why = whyNot(new Map(names.map((name) => [name, statSync(join(place, name)).size])));
  if (why) throw new Error(`The project in ${dir} cannot be read: ${why}.`);
  return names.map((name) => ({ name, text: readFileSync(join(place, name), 'utf8') }));
}
