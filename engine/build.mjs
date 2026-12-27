// Builds the page and the sample of every section into dist/, and with --kit also the installs.
import { buildKit } from './core/build/kit.mjs';
import { buildSection, sectionFolders } from './core/build/page.mjs';

for (const kind of await sectionFolders()) console.log(`dist/${kind}.html ${Math.round(await buildSection(kind) / 1024)} KB`);
if (process.argv.includes('--kit')) console.log(`dist/wildvolt.mjs ${Math.round(await buildKit() / 1024)} KB`);
