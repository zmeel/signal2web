import { deleteSignalAccount } from '../messaging/signal-accounts.ts';
import { inTransaction, type Database } from '../storage/database.ts';
import { RequestError } from '../request-error.ts';
import { deleteAllWhatsAppChats } from '../whatsapp/chats.ts';
import { recordAudit, type AuditDetails } from './audit-log.ts';
import { removeCredentials } from './enrolment.ts';
import { createResetInvite, createSignupInvite, deleteInvitesForUser } from './invites.ts';
import { deleteAllSessions } from './sessions.ts';
import { deleteUser, findUser, setUserDisabled } from './users.ts';

function requireOtherUser(database: Database, userId: string, by: AuditDetails): void {
  // Also guarantees that at least one administrator always remains.
  if (userId === by.actorId) throw new RequestError('own_account');
  if (!findUser(database, userId)) throw new RequestError('not_found');
}

export function inviteUser(database: Database, isAdmin: boolean, by: AuditDetails): string {
  return inTransaction(database, () => {
    recordAudit(database, 'invite_created', by);
    return createSignupInvite(database, isAdmin);
  });
}

/**
 * Removes every credential and all stored messages, and returns an invite to enrol again. The old private key
 * is gone afterwards, so an administrator gains no access to stored history.
 */
export function resetUser(database: Database, userId: string, by: AuditDetails): string {
  return inTransaction(database, () => {
    requireOtherUser(database, userId, by);
    // Sealed to the old key, so nobody could ever open these messages again.
    deleteSignalAccount(database, userId);
    deleteAllWhatsAppChats(database, userId);
    removeCredentials(database, userId);
    recordAudit(database, 'account_reset', { ...by, subjectId: userId });
    return createResetInvite(database, userId);
  });
}

export function changeUserDisabled(
  database: Database,
  userId: string,
  isDisabled: boolean,
  by: AuditDetails
): void {
  inTransaction(database, () => {
    requireOtherUser(database, userId, by);
    setUserDisabled(database, userId, isDisabled);
    if (isDisabled) deleteAllSessions(database, userId);
    const event = isDisabled ? 'account_disabled' : 'account_enabled';
    recordAudit(database, event, { ...by, subjectId: userId });
  });
}

export function removeUser(database: Database, userId: string, by: AuditDetails): void {
  inTransaction(database, () => {
    requireOtherUser(database, userId, by);
    deleteInvitesForUser(database, userId);
    deleteUser(database, userId);
    recordAudit(database, 'account_deleted', { ...by, subjectId: userId });
  });
}
