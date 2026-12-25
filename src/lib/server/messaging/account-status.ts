import type { AccountStatus } from '../../shared/linking.ts';
import type { AppContext } from '../app-context.ts';
import { isDemoAccount } from '../signal/demo-gateway.ts';
import { findSignalAccount } from './signal-accounts.ts';

/** The service forgets an account when the user has unlinked the device on the phone. */
async function isMissing({ devices }: AppContext, accountId: string): Promise<boolean> {
  if (!devices || isDemoAccount(accountId)) return false;
  // An interruption says nothing about the link itself.
  const accounts = await devices.listAccounts().catch(() => [accountId]);
  return !accounts.includes(accountId);
}

export async function readAccountStatus(
  context: AppContext,
  userId: string
): Promise<AccountStatus> {
  const account = findSignalAccount(context.database, context.masterKey, userId);
  return {
    isLinked: account !== undefined,
    isDemo: account !== undefined && isDemoAccount(account.accountId),
    isMissing: account !== undefined && (await isMissing(context, account.accountId)),
    isDemoServer: context.demo !== undefined
  };
}
