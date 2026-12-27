// Makes the three installs in dist/, all holding the same program: the one file, a zip of it,
// and a package for `npm install -g`. Run after board/build.mjs. Needs no network.
import { execSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { writeZip } from './lib/zip.mjs';

const root = new URL('../', import.meta.url);
const path = (name) => fileURLToPath(new URL(name, root));
const { version } = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));

const lfText = {
  name: 'lf-text',
  setup(plugin) {
    plugin.onLoad({ filter: /\.md$/ }, async (args) => ({
      contents: (await readFile(args.path, 'utf8')).replace(/\r\n/g, '\n'),
      loader: 'text',
    }));
  },
};

await mkdir(new URL('dist/', root), { recursive: true });
await build({
  entryPoints: [path('kit/playkiln.mjs')],
  outfile: path('dist/playkiln.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node18',
  // Written the older way so that an old Node can still read the file and print the line below.
  supported: { 'optional-chain': false, 'nullish-coalescing': false, 'logical-assignment': false },
  charset: 'utf8',
  plugins: [lfText],
  logLevel: 'warning',
  banner: {
    js: [
      "if (Number(process.versions.node.split('.')[0]) < 18) {",
      "  console.log('Playkiln needs Node 18 or later; this is Node ' + process.versions.node + '.');",
      '  process.exit(1);',
      '}',
    ].join('\n'),
  },
});
const program = await readFile(new URL('dist/playkiln.mjs', root));

const readme = [
  'Playkiln test kit: not the finished engine; its playtest replies are simulated.',
  'Attach this zip to an AI chat and say: unzip it, run "node playkiln.mjs" and do what it says.',
  'It needs Node 18 or later and no internet.',
].join('\n') + '\n';
await writeFile(new URL('dist/playkiln.zip', root), writeZip([
  { name: 'playkiln.mjs', data: program },
  { name: 'README.txt', data: Buffer.from(readme) },
]));

// Packed from a folder of its own, so the private development package never goes in.
const stage = new URL('dist/package/', root);
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
await writeFile(new URL('playkiln.mjs', stage), program);
await writeFile(new URL('package.json', stage), `${JSON.stringify({
  name: 'playkiln',
  version,
  description: 'Playkiln phase 0 test kit',
  private: true,
  type: 'module',
  bin: { playkiln: 'playkiln.mjs' },
  engines: { node: '>=18' },
}, null, 2)}\n`);
await writeFile(new URL('README.md', stage), [
  'Playkiln test kit: not the finished engine; its playtest replies are simulated.',
  'Run `playkiln` to see the first step. It needs Node 18 or later and no internet.',
].join('\n') + '\n');
execSync('npm pack --offline --ignore-scripts --pack-destination ..', { cwd: fileURLToPath(stage), stdio: 'pipe' });
await rm(stage, { recursive: true, force: true });
