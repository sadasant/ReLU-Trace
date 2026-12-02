import { execFileSync } from 'node:child_process';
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

  copyFileSync(join(repo, 'examples/machines.mjs'), join(consumer, 'machines.mjs'));
  copyFileSync(join(repo, 'examples/inspector-panel.mjs'), join(consumer, 'inspector-panel.mjs'));
  copyFileSync(join(repo, 'e2e/consumer/trace.mjs'), join(consumer, 'trace.mjs'));
  for (const page of ['index.html', 'panel.html']) copyFileSync(join(repo, 'e2e/consumer', page), join(consumer, page));
  const traces = execFileSync(process.execPath, ['--input-type=module', '-e', 'import { traces } from "./trace.mjs"; console.log(JSON.stringify(traces()));'], { cwd: consumer });
  writeFileSync(join(consumer, 'node-traces.json'), traces);

  const browserDir = join(repo, 'test-site', 'consumer');
  rmSync(browserDir, { recursive: true, force: true });
  cpSync(consumer, browserDir, { recursive: true });
} finally {
  rmSync(staging, { recursive: true, force: true });
}
