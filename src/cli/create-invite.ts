/**
 * Creates invite links from the server's command line. Needed for the very first
 * administrator, and when no administrator can sign in any more.
 *
 *   node src/cli/create-invite.ts admin
 *   node src/cli/create-invite.ts reset <user name>
 */
import { createAppContext, type AppContext } from '../lib/server/app-context.ts';
import { inviteUser, resetUser } from '../lib/server/accounts/administration.ts';
import { inviteLink } from '../lib/server/accounts/invites.ts';
import { findUserByName } from '../lib/server/accounts/users.ts';
import { refuseRoot } from '../lib/server/security/process-user.ts';

const usage = 'Usage: create-invite.ts admin | create-invite.ts reset <user name>';

function createInviteToken({ database }: AppContext, [command, name]: string[]): string {
  if (command === 'admin') return inviteUser(database, true, {});
  if (command !== 'reset' || !name) throw new Error(usage);
  const user = findUserByName(database, name);
  if (!user) throw new Error('No user has that name.');
  return resetUser(database, user.id, {});
}

function main(): void {
  refuseRoot(process.getuid?.());
  const context = createAppContext(process.env);
  const token = createInviteToken(context, process.argv.slice(2));
  process.stdout.write(`${inviteLink(context.config.origin, token)}\n`);
}

try {
  main();
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : 'Unknown error'}\n`);
  process.exitCode = 1;
}
