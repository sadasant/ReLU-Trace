import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = fileURLToPath(new URL('../', import.meta.url));
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run this check with npm run test:package or npm run test:e2e');
const staging = mkdtempSync(join(tmpdir(), 'relu-trace-pack-'));
const consumer = join(staging, 'consumer');
const run = (args) => execFileSync(process.execPath, args, { cwd: consumer, stdio: 'inherit' });

try {
  const [packed] = JSON.parse(execFileSync(process.execPath, [npm, 'pack', '--ignore-scripts', '--json', '--pack-destination', staging], { cwd: repo, encoding: 'utf8' }));
  mkdirSync(consumer);
  writeFileSync(join(consumer, 'package.json'), JSON.stringify({ name: 'relu-trace-consumer', type: 'module', private: true }));
  run([npm, 'install', '--no-audit', '--no-fund', '--ignore-scripts', join(staging, packed.filename)]);

  const guide = readFileSync(join(repo, 'docs/integrate.md'), 'utf8');
  const snippets = [...guide.matchAll(/```ts\n([\s\S]*?)\n```/g)].map(match => match[1]);
  const files = ['machine.ts', 'check.ts', 'browser.ts'];
  if (snippets.length !== files.length) throw new Error('Expected machine.ts, check.ts, and browser.ts in the Integrate guide');
  for (const [i, filename] of files.entries()) writeFileSync(join(consumer, filename), snippets[i]);
  run([join(repo, 'node_modules/typescript/lib/tsc.js'), '--strict', '--target', 'es2022', '--module', 'nodenext', ...files]);
  run(['--test', 'check.js']);

  // Replay the four recorded website decisions without fetching the website in CI.
  const replay = /```js\n(\/\/ replay\.mjs\n[\s\S]*?)\n```[\s\S]*?```text\n([\s\S]*?)\n```/.exec(guide);
  if (!replay) throw new Error('Expected replay.mjs and its output in the Integrate guide');
  writeFileSync(join(consumer, 'replay.mjs'), replay[1]);
  const replayed = execFileSync(process.execPath, ['replay.mjs', 'node_modules/relu-trace/docs/chooser-decisions.json'], { cwd: consumer, encoding: 'utf8' }).trimEnd();
  if (replayed !== replay[2]) throw new Error(`Expected chooser replay:\n${replay[2]}\nIt printed:\n${replayed}`);
  // The guide's mistaken replay fails with the disagreement the guide names.
  const mistake = /Change ``(.+?)`` to ``(.+?)``[\s\S]*?first disagreement: `(.+?)`/.exec(guide);
  if (!mistake || !replay[1].includes(mistake[1])) throw new Error('Expected the mistaken replay to change a line of replay.mjs');
  writeFileSync(join(consumer, 'mistake.mjs'), replay[1].replace(mistake[1], mistake[2]));
  const mistaken = spawnSync(process.execPath, ['mistake.mjs', 'node_modules/relu-trace/docs/chooser-decisions.json'], { cwd: consumer, encoding: 'utf8' });
  if (mistaken.status === 0 || !mistaken.stderr.includes(mistake[3])) {
    throw new Error(`Expected the mistaken replay to fail with ${mistake[3]}. It exited ${mistaken.status}:\n${mistaken.stderr}`);
  }

  // The README's example prints what the README says it prints.
  const readme = readFileSync(join(repo, 'README.md'), 'utf8');
  const example = /```js\n([\s\S]*?)\n```\n\n```text\n([\s\S]*?)\n```/.exec(readme);
  if (!example) throw new Error('Expected a js block followed by its output as a text block in README.md');
  writeFileSync(join(consumer, 'readme.mjs'), example[1]);
  const printed = execFileSync(process.execPath, ['readme.mjs'], { cwd: consumer, encoding: 'utf8' }).trimEnd();
  if (printed !== example[2]) throw new Error(`README.md says its example prints:\n${example[2]}\nIt printed:\n${printed}`);

  // The Draw guide's two files, cut from the guide, are drawn in the browser by e2e/consumer.spec.mjs.
  const draw = readFileSync(join(repo, 'docs/draw.md'), 'utf8');
  const [circle] = [...draw.matchAll(/```js\n([\s\S]*?)\n```/g)].map(match => match[1]);
  const [style, ...more] = [...draw.matchAll(/```css\n([\s\S]*?)\n```/g)].map(match => match[1]);
  if (!circle?.includes('export function drawCircle') || !style || more.length) throw new Error('Expected circle.mjs first and one circle.css in the Draw guide');
  writeFileSync(join(consumer, 'circle.mjs'), circle);
  writeFileSync(join(consumer, 'circle.css'), style);

  copyFileSync(join(repo, 'examples/machines.mjs'), join(consumer, 'machines.mjs'));
  copyFileSync(join(repo, 'examples/inspector-panel.mjs'), join(consumer, 'inspector-panel.mjs'));
  copyFileSync(join(repo, 'e2e/consumer/trace.mjs'), join(consumer, 'trace.mjs'));
  for (const page of ['index.html', 'panel.html', 'circle.html']) copyFileSync(join(repo, 'e2e/consumer', page), join(consumer, page));
  const traces = execFileSync(process.execPath, ['--input-type=module', '-e', 'import { traces } from "./trace.mjs"; console.log(JSON.stringify(traces()));'], { cwd: consumer });
  writeFileSync(join(consumer, 'node-traces.json'), traces);

  const browserDir = join(repo, 'test-site', 'consumer');
  rmSync(browserDir, { recursive: true, force: true });
  cpSync(consumer, browserDir, { recursive: true });
} finally {
  rmSync(staging, { recursive: true, force: true });
}
