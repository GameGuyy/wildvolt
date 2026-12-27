// Builds the game page of one section: joins the core's page with the section's own markup, styles and code into one
// text, which the section fills with a game. Also turns the section's sample into a finished web file.
import { build, transform } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ENGINE = new URL('../../', import.meta.url);
export const DIST = new URL('dist/', ENGINE);
/** The largest web file. */
const MOST = 400 * 1024;

export const read = async (url) => (await readFile(url, 'utf8')).replace(/\r\n/g, '\n');

/** Guides are Markdown files that the program holds as text. */
export const guidesAsText = {
  name: 'text',
  setup: (plugin) => plugin.onLoad({ filter: /\.md$/ }, async ({ path }) => ({ contents: await read(pathToFileURL(path)), loader: 'text' })),
};

/** Shaders, and parts of them, are long texts that begin like this: drops their comments and needless spaces. */
const SHADER = /`(#version|\$\{[A-Z_]+\}|\n(uniform|layout))[^`]*`/g;
const shortShaders = {
  name: 'shaders',
  setup: (plugin) => plugin.onLoad({ filter: /[\\/]page[\\/]\w+\.js$/ }, async ({ path }) => (
    { contents: (await read(pathToFileURL(path))).replace(SHADER, (text) => (/void main|\bvec\d/.test(text) ? shorten(text) : text)), loader: 'js' }
  )),
};
function shorten(shader) {
  let out = '';
  for (const line of shader.split('\n')) {
    if (/^`?#/.test(line)) { out += `${out && !out.endsWith('\n') ? '\n' : ''}${line}\n`; continue; } // these need a line of their own
    const code = line.replace(/\/\/.*$/, '').trim().replace(/ ?([=*/<>(){},;?:&|]) ?/g, '$1').replace(/([\w.)\]]) ([+-]) (?=[\w.(])/g, '$1$2');
    out += /[;{},(]$/.test(code) || !code ? code : `${code}\n`;
  }
  return out;
}

/** The kinds that have a folder beside `engine/sections/index.mjs`, whether the kit lists them or not. */
export async function sectionFolders() {
  const entries = await readdir(new URL('sections/', ENGINE), { withFileTypes: true });
  return entries.filter((entry) => entry.isDirectory()).map(({ name }) => name);
}

/** The names of `page/short.txt`: fields that only the page's own code uses. They are shortened as local names are. */
async function shortNames(own) {
  const text = await read(new URL('short.txt', own)).catch(() => '');
  return text.trim() ? new RegExp(`^(${text.trim().split(/\s+/).join('|')})$`) : undefined;
}

async function joinPage(folder) {
  const core = new URL('core/page/', ENGINE);
  const own = new URL('page/', folder);
  // The only comments that stay are the marks of onlyUsed in core/fill.mjs. What stands after `KIT:` is for authors, not for players.
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL('main.js', own))],
    bundle: true, write: false, format: 'iife', minify: true, target: 'es2020', legalComments: 'inline', dropLabels: ['KIT'], mangleProps: await shortNames(own), plugins: [shortShaders],
  });
  const { code: css } = await transform(await read(new URL('page.css', core)) + await read(new URL('page.css', own)), { loader: 'css', minify: true });
  const script = outputFiles[0].text.trim().replaceAll('</script', '<\\/script');
  const [html, screens] = [await read(new URL('index.html', core)), await read(new URL('screens.html', own))];
  return html.replace('<!--SCREENS-->\n', () => screens)
    .replace('/*CSS*/', () => css.trim()).replace('/*SCRIPT*/', () => script);
}

/** The section's sample game, compiled and built by the section itself. */
async function buildSample(kind, folder) {
  const bundle = new URL(`${kind}.section.mjs`, DIST);
  await build({ entryPoints: [fileURLToPath(new URL('index.mjs', folder))], outfile: fileURLToPath(bundle), bundle: true, platform: 'node', format: 'esm', plugins: [guidesAsText], logLevel: 'warning' });
  const { default: section } = await import(`${bundle.href}?${Date.now()}`);
  const place = new URL('sample/', folder);
  const names = (await readdir(place)).filter((name) => name.endsWith('.wv'));
  const { game, problems } = section.compile(await Promise.all(names.map(async (name) => ({ name, text: await read(new URL(name, place)) }))));
  if (!game) throw new Error(problems.map((p) => `${p.file}:${p.line} ${p.text}`).join('\n'));
  return section.page(game, { gameId: 'sample', version: 1 });
}

/** Makes dist/<kind>.page.mjs, which the section imports, and dist/<kind>.html, its sample. Gives the sample's bytes. */
export async function buildSection(kind) {
  const folder = new URL(`sections/${kind}/`, ENGINE);
  await mkdir(DIST, { recursive: true });
  await writeFile(new URL(`${kind}.page.mjs`, DIST), `// Made by build.mjs.\nexport const page = ${JSON.stringify(await joinPage(folder))};\n`);
  const sample = await buildSample(kind, folder);
  await writeFile(new URL(`${kind}.html`, DIST), sample);
  const size = Buffer.byteLength(sample);
  if (size > MOST) throw new Error(`The page of ${kind} is larger than 400 KB.`);
  return size;
}
