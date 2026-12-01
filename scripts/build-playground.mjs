import { cp, mkdir } from 'node:fs/promises';

const atRoot = path => new URL(`../${path}`, import.meta.url);
await mkdir(atRoot('site'), { recursive: true });
await cp(atRoot('playground'), atRoot('site'), { recursive: true });
for (const dir of ['dist', 'examples']) {
  await cp(atRoot(dir), atRoot(`site/${dir}`), { recursive: true });
}
console.log('Static playground built in site/');
