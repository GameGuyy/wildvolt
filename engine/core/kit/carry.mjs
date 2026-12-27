// A shipped web file also carries its project, so that a new chat can go on from the web file alone.
import { writeZip } from '../../../phase0/kit/lib/zip.mjs';

const MARK = '<!--wildvolt-project:';
const OLD_MARK = '<!--playkiln-project:'; // the name until 27 December 2026
const END = '-->';

/** The page with `project` (volt.json's content) and the source files behind it. The log and undo stay out. */
export function withProject(page, project, files) {
  const zip = writeZip([
    { name: 'volt.json', data: Buffer.from(`${JSON.stringify(project, null, 2)}\n`) },
    ...files.map(({ name, text }) => ({ name: `src/${name}`, data: Buffer.from(text) })),
  ]);
  return `${page.trimEnd()}\n${MARK}${zip.toString('base64')}${END}\n`;
}

/** The project's bytes, also when the file is a web page that holds them. Throws the reason if it holds none. */
export function projectIn(bytes) {
  if (!/^\s*</.test(bytes.subarray(0, 200).toString('latin1'))) return bytes;
  const mark = bytes.lastIndexOf(MARK) < 0 ? OLD_MARK : MARK;
  const from = bytes.lastIndexOf(mark);
  const to = bytes.indexOf(END, from + mark.length);
  if (from < 0 || to < 0) throw new Error('it is a web page without a project inside. Ask for the .volt.zip file');
  return Buffer.from(bytes.subarray(from + mark.length, to).toString('latin1'), 'base64');
}
