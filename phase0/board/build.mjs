// Compiles the board and writes the finished page as text into
// kit/lib/board.generated.mjs, so the kit never reads files at run time.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import asc from 'assemblyscript/asc';
import { transform } from 'esbuild';

const root = new URL('../', import.meta.url);
const text = (path) => readFile(new URL(path, root), 'utf8');

await mkdir(new URL('dist/', root), { recursive: true });
const { error, stderr } = await asc.main([
  'board/board.ts', '--outFile', 'dist/board.wasm', '--baseDir', fileURLToPath(root),
  '--runtime', 'minimal', '--noAssert', '-O3',
]);
if (error) {
  console.error(stderr.toString());
  throw error;
}

const wasm = await readFile(new URL('dist/board.wasm', root));
const script = await transform(await text('board/view.js'), {
  define: { BOARD_WASM: JSON.stringify(wasm.toString('base64')) },
  format: 'iife',
  minify: true,
  target: 'es2020',
});
const style = await transform(await text('board/page.css'), { loader: 'css', minify: true });

// Functions, because `$` has a meaning in replacement text.
const page = (await text('board/page.html'))
  .replace('__PK_STYLE__', () => style.code.trim())
  .replace('__PK_SCRIPT__', () => script.code.trim().replaceAll('</script', '<\\/script'));

await writeFile(
  new URL('kit/lib/board.generated.mjs', root),
  `// Written by board/build.mjs. Do not edit.\nexport const page = ${JSON.stringify(page)};\n`,
);
