import { copyFile, cp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';

const atRoot = path => new URL(`../${path}`, import.meta.url);
// Pages serves everything inside site/, including any files left by a prior build.
await rm(atRoot('site'), { recursive: true, force: true });
await mkdir(atRoot('site/dist'), { recursive: true });
await mkdir(atRoot('site/examples'));
for (const file of await readdir(atRoot('playground'), { withFileTypes: true })) {
  if (file.isFile()) await copyFile(atRoot(`playground/${file.name}`), atRoot(`site/${file.name}`));
}
for (const file of await readdir(atRoot('dist'), { withFileTypes: true })) {
  if (file.isFile() && file.name.endsWith('.js')) {
    await copyFile(atRoot(`dist/${file.name}`), atRoot(`site/dist/${file.name}`));
  }
}
await copyFile(atRoot('examples/machines.mjs'), atRoot('site/examples/machines.mjs'));
await copyFile(atRoot('examples/by-hand.mjs'), atRoot('site/examples/by-hand.mjs'));
await cp(atRoot('playground/fonts'), atRoot('site/fonts'), { recursive: true });
// The Sokoban page has the same notebook as the playground's page. It is written once, in index.html, and cut out for the other.
const notebook = /<!-- notebook:[^\n]*-->\n([\s\S]*?)[ \t]*<!-- \/notebook -->\n/.exec(await readFile(atRoot('playground/index.html'), 'utf8'));
const sokoban = await readFile(atRoot('playground/sokoban.html'), 'utf8');
if (!notebook || !sokoban.includes('<!-- notebook -->')) throw new Error('Expected the notebook between its comments in index.html, and its place marked in sokoban.html');
const page = sokoban.replace(/[ \t]*<!-- notebook -->\r?\n/, () => notebook[1]);
if (page === sokoban) throw new Error('The notebook was not put into sokoban.html: its mark has to stand on a line of its own');
await writeFile(atRoot('site/sokoban.html'), page);
console.log('Static playground built in site/');
