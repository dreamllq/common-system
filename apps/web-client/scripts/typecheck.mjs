import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const baselineFile = path.join(root, 'typecheck-baseline.json');
const update = process.argv.includes('--update');
const force = process.argv.includes('--force');

const require = createRequire(import.meta.url);
const tsc = require.resolve('typescript/bin/tsc');
const configs = spawnSync(process.execPath, [tsc, '--noEmit', '-p', 'tsconfig.node.json', '--pretty', 'false'], { cwd: root, encoding: 'utf8' });
if (configs.error) {
  console.error(configs.error.message);
  process.exit(2);
}
if (configs.status !== 0) {
  console.log(configs.stdout.trim());
  console.error('typecheck: errors in vite.config.ts / vitest.config.ts / openapi-ts.config.ts');
  process.exit(1);
}

const vueTsc = require.resolve('vue-tsc/bin/vue-tsc.js');
const run = spawnSync(process.execPath, [vueTsc, '--noEmit', '--pretty', 'false'], { cwd: root, encoding: 'utf8' });
if (run.error) {
  console.error(run.error.message);
  process.exit(2);
}

const output = `${run.stdout}${run.stderr}`;
const current = {};
const messages = {};
for (const line of output.split('\n')) {
  const match = line.match(/^(.+?)\(\d+,\d+\): error TS\d+:/);
  if (match) {
    current[match[1]] = (current[match[1]] || 0) + 1;
    (messages[match[1]] ||= new Set()).add(line);
  }
}
const sorted = (counts) => Object.fromEntries(Object.entries(counts).sort(([a], [b]) => (a < b ? -1 : 1)));
const total = (counts) => Object.values(counts).reduce((sum, n) => sum + n, 0);

const hasBaseline = fs.existsSync(baselineFile);
const baseline = hasBaseline ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : {};
const grown = Object.keys(current).filter((file) => current[file] > (baseline[file] || 0));
const shrunk = Object.keys(baseline).filter((file) => (current[file] || 0) < baseline[file]);
const introduced = Object.keys(current).filter((file) => !(file in baseline));

const printReport = (files) => {
  for (const file of files) {
    for (const line of messages[file] || []) {
      console.log(line.length > 400 ? `${line.slice(0, 400)}...` : line);
    }
  }
};

if (update) {
  if (hasBaseline && grown.length > 0 && !force) {
    console.error(`Refusing to raise the baseline for: ${grown.join(', ')} (use --force on purpose)`);
    process.exit(1);
  }
  if (total(current) === 0) {
    fs.rmSync(baselineFile, { force: true });
    console.log('typecheck: no errors left, baseline removed');
  } else {
    fs.writeFileSync(baselineFile, `${JSON.stringify(sorted(current), null, 2)}\n`);
    console.log(`typecheck: baseline ${hasBaseline ? 'updated' : 'created'} with ${total(current)} errors in ${Object.keys(current).length} files`);
  }
  process.exit(0);
}

const failed = [...new Set([...introduced, ...grown])];
if (failed.length > 0) {
  console.error(
    [
      `typecheck: ${failed.length} file(s) are worse than the baseline:`,
      ...introduced.map((file) => `  new   ${file} (${current[file]} errors)`),
      ...grown.filter((file) => !introduced.includes(file)).map((file) => `  grew  ${file} (${baseline[file]} -> ${current[file]})`)
    ].join('\n')
  );
  printReport(failed);
  process.exit(1);
}

console.log(
  `typecheck: ok, no new errors (${total(current)} known errors in ${Object.keys(current).length} files, ${shrunk.length} file(s) improved)`
);
