import { execFileSync } from 'node:child_process';

const files = ['-f', 'compose.yaml', '-f', 'tests/e2e/compose.yaml'];

function runNode(...command: string[]): string {
  const run = ['compose', ...files, 'exec', '-T', 'app', 'node', ...command];
  const env = { ...process.env, ORIGIN: 'http://localhost:4173' };
  return execFileSync('docker', run, { encoding: 'utf8', env }).trim();
}

/** Runs the same command that a server administrator would use. */
export function createInviteOnServer(...command: string[]): string {
  return runNode('src/cli/create-invite.ts', ...command);
}

/** Pretends that everyone signed in long ago, instead of waiting ten minutes. */
export function forgetRecentSignIns(): void {
  const sql = 'UPDATE sessions SET authenticated_at = 0';
  const script = `new (require('node:sqlite').DatabaseSync)('/data/signal2web.db').exec('${sql}')`;
  runNode('-e', script);
}
