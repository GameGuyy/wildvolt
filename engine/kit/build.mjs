// Makes the installs in dist/, all holding the same program: the one file, a skill to install once in an AI's settings,
// and a package for `npm install -g`. Run after ../build.mjs, which makes the game page. Needs no network.
import { execSync } from 'node:child_process';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { writeZip } from '../../phase0/kit/lib/zip.mjs';

const root = new URL('../', import.meta.url);
const path = (name) => fileURLToPath(new URL(name, root));
const text = async (name) => (await readFile(path(name), 'utf8')).replace(/\r\n/g, '\n');
const { version } = JSON.parse(await text('package.json'));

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
  define: { 'process.env.PLAYKILN_VERSION': JSON.stringify(version) },
  plugins: [{
    name: 'text',
    setup: (plugin) => plugin.onLoad({ filter: /\.md$/ }, async (args) => ({ contents: (await readFile(args.path, 'utf8')).replace(/\r\n/g, '\n'), loader: 'text' })),
  }],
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
const licence = Buffer.from(await text('../LICENSE'));

// The kinds with a guide of their own: one folder for each section beside this file.
const kinds = (await readdir(new URL('./', import.meta.url), { withFileTypes: true })).filter((entry) => entry.isDirectory() && entry.name !== 'lib').map(({ name }) => name);
const guides = await Promise.all(kinds.map(async (kind) => ({ name: `playkiln/guides/${kind}.md`, data: Buffer.from(await text(`kit/${kind}/guide.md`)) })));
await writeFile(new URL('dist/playkiln.zip', root), writeZip([
  { name: 'playkiln/SKILL.md', data: Buffer.from(await text('kit/SKILL.md')) },
  { name: 'playkiln/playkiln.mjs', data: program },
  { name: 'playkiln/LICENSE', data: licence },
  ...guides,
]));

// Packed from a folder of its own, so the private development package never goes in.
const stage = new URL('dist/package/', root);
await rm(stage, { recursive: true, force: true });
await mkdir(stage, { recursive: true });
await writeFile(new URL('playkiln.mjs', stage), program);
await writeFile(new URL('LICENSE', stage), licence);
await writeFile(new URL('package.json', stage), `${JSON.stringify({
  name: 'playkiln',
  version,
  description: 'Write, really playtest and ship a small 3D game as one web file. Racing is ready.',
  license: 'MIT',
  private: true,
  type: 'module',
  bin: { playkiln: 'playkiln.mjs' },
  engines: { node: '>=18' },
}, null, 2)}\n`);
await writeFile(new URL('README.md', stage), 'Run `playkiln` to see the first step. It needs Node 18 or later and no internet.\n');
execSync('npm pack --offline --ignore-scripts --pack-destination ..', { cwd: fileURLToPath(stage), stdio: 'pipe' });
await rm(stage, { recursive: true, force: true });

console.log(`dist/playkiln.mjs ${Math.round(program.length / 1024)} KB`);
