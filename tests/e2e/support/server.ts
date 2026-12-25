import { execFileSync } from 'node:child_process';

const files = ['-f', 'compose.yaml', '-f', 'tests/e2e/compose.yaml'];

/** The demo server, or the one that is connected to an imitation of Signal. */
type Server = 'app' | 'linked-app';

function runNode(server: Server, ...command: string[]): string {
  const run = ['compose', ...files, 'exec', '-T', server, 'node', ...command];
  const env = { ...process.env, ORIGIN: 'http://localhost:4173' };
  return execFileSync('docker', run, { encoding: 'utf8', env }).trim();
}

/** Runs the same command that a server administrator would use. */
export function createInviteOnServer(...command: string[]): string {
  return runNode('app', 'src/cli/create-invite.ts', ...command);
}

export function createInviteOnLinkedServer(...command: string[]): string {
  return runNode('linked-app', 'src/cli/create-invite.ts', ...command);
}

/** Pretends that everyone signed in long ago, instead of waiting ten minutes. */
export function forgetRecentSignIns(): void {
  const sql = 'UPDATE sessions SET authenticated_at = 0';
  const script = `new (require('node:sqlite').DatabaseSync)('/data/signal2web.db', { timeout: 5000 }).exec('${sql}')`;
  runNode('app', '-e', script);
}
