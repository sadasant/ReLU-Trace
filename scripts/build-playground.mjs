import { copyFile, cp, mkdir, readdir, rm } from 'node:fs/promises';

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
await cp(atRoot('playground/fonts'), atRoot('site/fonts'), { recursive: true });
console.log('Static playground built in site/');
