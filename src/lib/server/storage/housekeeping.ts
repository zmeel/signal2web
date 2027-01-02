import { deleteOldAuditEntries } from '../accounts/audit-log.ts';
import { deleteExpiredInvites } from '../accounts/invites.ts';
import { deleteExpiredSessions } from '../accounts/sessions.ts';
import type { AppContext } from '../app-context.ts';
import { hour, minute } from '../security/durations.ts';
import type { SignalGateway } from '../signal/gateway.ts';
import { deleteOldUploads, deleteOrphanedFiles } from '../messaging/attachments.ts';
import { describeError, log } from '../logger.ts';
import { deleteOrphanedWhatsAppFiles, deleteUnfinishedWhatsAppChats } from '../whatsapp/chats.ts';
import type { Database } from './database.ts';

export function removeExpiredRecords(database: Database): void {
  deleteExpiredSessions(database);
  deleteExpiredInvites(database);
  deleteOldAuditEntries(database);
  deleteOldUploads(database);
  deleteUnfinishedWhatsAppChats(database);
}

async function clean(context: AppContext): Promise<void> {
  const { database, attachmentFiles } = context;
  try {
    removeExpiredRecords(database);
    await deleteOrphanedFiles(database, attachmentFiles);
    await deleteOrphanedWhatsAppFiles(context);
  } catch (error) {
    log('housekeeping_failed', describeError(error));
  }
}

export function scheduleHousekeeping(context: AppContext): void {
  void clean(context);
  // unref: the timer must not keep the process alive during shutdown.
  setInterval(() => void clean(context), hour).unref();
}

/** Shorter, because these files are not encrypted. */
export function scheduleLeftoverRemoval(signal: SignalGateway): void {
  const remove = () =>
    signal.deleteLeftovers().catch((error: unknown) => {
      log('signal_unavailable', describeError(error));
    });
  setInterval(() => void remove(), 10 * minute).unref();
}
