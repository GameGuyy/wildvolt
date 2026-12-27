// Joins the page, its styles and its code into one text, which `src/page.mjs`
// fills with a game. Also writes the sample game to dist/sample.html.

import { build, transform } from 'esbuild';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { compile } from './src/lang.mjs';

const MOST = 400 * 1024;
const at = (name) => new URL(name, import.meta.url);
/** Without the line ends of Windows, so that every copy of the code builds the same file. */
const read = async (path) => (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');

const { outputFiles } = await build({
  entryPoints: [fileURLToPath(at('page/main.js'))], bundle: true, write: false, format: 'iife', minify: true, target: 'es2020', legalComments: 'none',
  plugins: [{
    // Shaders are long texts: drop their comments and needless spaces.
    name: 'shaders',
    setup({ onLoad }) {
      onLoad({ filter: /[\\/]page[\\/]\w+\.js$/ }, async ({ path }) => {
        const text = await read(path);
        return { contents: text.replace(/`(#version|\$\{[A-Z_]+\}|\nuniform)[^`]*`/g, shorten), loader: 'js' };
      });
    },
  }],
});
function shorten(shader) {
  let out = '';
  for (const line of shader.split('\n')) {
    if (/^`?#/.test(line)) { out += `${out && !out.endsWith('\n') ? '\n' : ''}${line}\n`; continue; } // these need a line of their own
    const code = line.replace(/\/\/.*$/, '').trim().replace(/ ?([=*/<>(){},;?:&|]) ?/g, '$1').replace(/([\w.)\]]) ([+-]) (?=[\w.(])/g, '$1$2');
    out += /[;{},(]$/.test(code) || !code ? code : `${code}\n`;
  }
  return out;
}

const css = (await transform(await read(at('page/page.css')), { loader: 'css', minify: true })).code;
const html = await read(at('page/index.html'));
const script = outputFiles[0].text.trim().replaceAll('</script', '<\\/script');
const page = html.replace('/*CSS*/', () => css.trim()).replace('/*SCRIPT*/', () => script);
await mkdir(at('dist/'), { recursive: true });
await writeFile(at('dist/page.generated.mjs'), `// Made by build.mjs.\nexport const page = ${JSON.stringify(page)};\n`);

const files = [];
for (const name of (await readdir(at('sample/'))).filter((n) => n.endsWith('.wv'))) files.push({ name, text: await read(at(`sample/${name}`)) });
const { game, problems } = compile(files);
if (!game) throw new Error(problems.map((p) => `${p.file}:${p.line} ${p.text}`).join('\n'));
const { buildGame } = await import('./src/page.mjs');
const sample = buildGame(game, { gameId: 'sample', version: 1 });
await writeFile(at('dist/sample.html'), sample);
const size = Buffer.byteLength(sample);
console.log(`dist/sample.html ${Math.round(size / 1024)} KB`);
if (size > MOST) throw new Error('The page is larger than 400 KB.');
