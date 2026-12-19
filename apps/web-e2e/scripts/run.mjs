import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serverEnv } from '../src/config/env.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const compose = ['docker', 'compose', '--file', path.join(root, 'compose.test.yaml'), '--project-name', 'custom-web-test'];
const childEnv = { ...process.env, ...serverEnv };

const composeRun = (...args) => spawnSync(compose[0], [...compose.slice(1), ...args], { cwd: root, stdio: 'inherit' });

let tornDown = false;
const teardown = () => {
  if (tornDown) return;
  tornDown = true;
  composeRun('down', '--volumes', '--remove-orphans');
};
process.on('SIGINT', () => {
  teardown();
  process.exit(130);
});
process.on('SIGTERM', () => {
  teardown();
  process.exit(143);
});

const serverScript = (script) => spawnSync('pnpm', ['--filter', 'web-server', 'run', script], { cwd: root, stdio: 'inherit', env: childEnv });

const prepareDatabase = () => {
  const migration = serverScript('typeorm:run');
  if (migration.status !== 0) return migration.status ?? 1;
  const seed = serverScript('seed');
  return seed.status ?? 1;
};

const playwrightArgs = process.argv.slice(2);
if (playwrightArgs[0] === '--') playwrightArgs.shift();

teardown();
const up = composeRun('up', '--detach', '--wait');
if (up.status !== 0) {
  teardown();
  process.exit(up.status ?? 1);
}

const prepared = prepareDatabase();
if (prepared !== 0) {
  teardown();
  process.exit(prepared);
}

try {
  const playwright = spawn('pnpm', ['exec', 'playwright', 'test', ...playwrightArgs], {
    cwd: path.resolve(here, '..'),
    stdio: 'inherit',
    env: childEnv
  });
  const status = await new Promise((resolve) => {
    playwright.on('exit', (code, signal) => resolve(signal ? 1 : (code ?? 1)));
  });
  tornDown = false;
  process.exitCode = status;
} finally {
  teardown();
}
