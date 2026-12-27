// Makes the installs, all holding the same program: the one file, a skill to install once in an AI's settings, and a
// package for `npm install -g`. The pages of its sections must be built before. Needs no network.
import { execSync } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { writeZip } from '../kit/zip.mjs';
import { DIST, ENGINE, guidesAsText, read } from './page.mjs';

const path = (name) => fileURLToPath(new URL(name, ENGINE));
const text = (name) => read(new URL(name, ENGINE));

/**
 * Writes wildvolt.mjs, wildvolt.zip and the npm package into `dist`. `list` is the module that names the ready
 * sections; only our own tests give another. Gives the size of the program in bytes.
 */
export async function buildKit({ dist = DIST, list = path('sections/index.mjs') } = {}) {
  const { version } = JSON.parse(await text('package.json'));
  await mkdir(dist, { recursive: true });
  const { metafile } = await build({
    entryPoints: [path('core/kit/wildvolt.mjs')],
    outfile: fileURLToPath(new URL('wildvolt.mjs', dist)),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node18',
    // Written the older way so that an old Node can still read the file and print the line below.
    supported: { 'optional-chain': false, 'nullish-coalescing': false, 'logical-assignment': false },
    charset: 'utf8',
    define: { 'process.env.WILDVOLT_VERSION': JSON.stringify(version) },
    plugins: [guidesAsText, { name: 'sections', setup: (plugin) => plugin.onResolve({ filter: /\/sections\/index\.mjs$/ }, () => ({ path: list })) }],
    metafile: true,
    logLevel: 'warning',
    banner: {
      js: [
        "if (Number(process.versions.node.split('.')[0]) < 18) {",
        "  console.log('Wildvolt needs Node 18 or later; this is Node ' + process.versions.node + '.');",
        '  process.exit(1);',
        '}',
      ].join('\n'),
    },
  });
  const program = await readFile(new URL('wildvolt.mjs', dist));
  // The program holds free fonts, whose licences go with them.
  const licence = Buffer.from(`${await text('../LICENSE')}\n\n${await text('letters/LICENSES.txt')}`);

  // The guides that the program holds are those of its ready sections.
  const having = (file) => Object.keys(metafile.inputs).map((name) => name.match(/sections\/([^/]+)\/([\w.]+)$/)).filter((found) => found?.[2] === file).map(([, kind]) => kind).sort();
  const [kinds, ready] = ['guide.md', 'index.mjs'].map(having);
  const odd = ready.find((kind) => !/^[a-z][a-z0-9]*$/.test(kind));
  if (odd) throw new Error(`"${odd}" cannot be the name of a section: its folder is named as its kind, one word of small letters and digits, as in game "Name" { kind: racing }.`);
  if (kinds.join() !== ready.join()) throw new Error(`Each section takes its own guide.md in. Sections: ${ready.join(', ')}. Guides: ${kinds.join(', ')}.`);
  // A section may have more pages beside its guide: looks.md of racing goes along as guides/racing-looks.md.
  const pages = Object.keys(metafile.inputs).map((name) => name.match(/sections\/([^/]+)\/(\w+)\.md$/)).filter((found) => found && kinds.includes(found[1])).sort((a, b) => a.index - b.index);
  const guides = await Promise.all(pages.map(async ([, kind, page]) => ({ name: `wildvolt/guides/${kind}${page === 'guide' ? '' : `-${page}`}.md`, data: Buffer.from(await text(`sections/${kind}/${page}.md`)) })));
  await writeFile(new URL('wildvolt.zip', dist), writeZip([
    { name: 'wildvolt/SKILL.md', data: Buffer.from(await text('core/kit/SKILL.md')) },
    { name: 'wildvolt/wildvolt.mjs', data: program },
    { name: 'wildvolt/LICENSE', data: licence },
    ...guides,
  ]));

  // Packed from a folder of its own, so the private development package never goes in.
  const stage = new URL('package/', dist);
  await rm(stage, { recursive: true, force: true });
  await mkdir(stage, { recursive: true });
  await writeFile(new URL('wildvolt.mjs', stage), program);
  await writeFile(new URL('LICENSE', stage), licence);
  await writeFile(new URL('package.json', stage), `${JSON.stringify({
    name: 'wildvolt',
    version,
    description: 'Write, really playtest and ship a small 3D game as one web file.',
    license: 'MIT',
    private: true,
    type: 'module',
    bin: { wildvolt: 'wildvolt.mjs' },
    engines: { node: '>=18' },
  }, null, 2)}\n`);
  await writeFile(new URL('README.md', stage), 'Run `wildvolt` to see the first step. It needs Node 18 or later and no internet.\n');
  execSync('npm pack --offline --ignore-scripts --pack-destination ..', { cwd: fileURLToPath(stage), stdio: 'pipe' });
  await rm(stage, { recursive: true, force: true });
  return program.length;
}
