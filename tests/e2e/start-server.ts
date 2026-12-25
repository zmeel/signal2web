/** Starts the test container. Extra arguments go to "docker compose up". */
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const folder = '.e2e';
mkdirSync(folder, { recursive: true });
// Readable for all, because the container runs as a different user. It protects nothing real.
writeFileSync(`${folder}/master.key`, randomBytes(32).toString('base64'), { mode: 0o644 });

const files = ['-f', 'compose.yaml', '-f', 'tests/e2e/compose.yaml'];
const up = ['up', '--force-recreate', '--wait', ...process.argv.slice(2)];
const env = { ...process.env, ORIGIN: 'http://localhost:4173' };
const result = spawnSync('docker', ['compose', ...files, ...up], { stdio: 'inherit', env });
process.exitCode = result.status ?? 1;
