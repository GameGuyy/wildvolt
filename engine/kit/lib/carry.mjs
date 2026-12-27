// A shipped web file also carries its project, so that a new chat can go on from the web file alone.
import { writeZip } from '../../../phase0/kit/lib/zip.mjs';

const MARK = '<!--playkiln-project:';
const END = '-->';

/** The page with `project` (kiln.json's content) and the source files behind it. The log and undo stay out. */
export function withProject(page, project, files) {
  const zip = writeZip([
    { name: 'kiln.json', data: Buffer.from(`${JSON.stringify(project, null, 2)}\n`) },
    ...files.map(({ name, text }) => ({ name: `src/${name}`, data: Buffer.from(text) })),
  ]);
  return `${page.trimEnd()}\n${MARK}${zip.toString('base64')}${END}\n`;
}

/** The project's bytes, also when the file is a web page that holds them. Throws the reason if it holds none. */
export function projectIn(bytes) {
  if (!/^\s*</.test(bytes.subarray(0, 200).toString('latin1'))) return bytes;
  const from = bytes.lastIndexOf(MARK);
  const to = bytes.indexOf(END, from + MARK.length);
  if (from < 0 || to < 0) throw new Error('it is a web page without a project inside. Ask for the .kiln.zip file');
  return Buffer.from(bytes.subarray(from + MARK.length, to).toString('latin1'), 'base64');
}
