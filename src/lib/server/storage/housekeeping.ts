import { deleteOldAuditEntries } from '../accounts/audit-log.ts';
import { deleteExpiredInvites } from '../accounts/invites.ts';
import { deleteExpiredSessions } from '../accounts/sessions.ts';
import { hour } from '../security/durations.ts';
import { deleteOldUploads, deleteOrphanedFiles } from '../messaging/attachments.ts';
import { describeError, log } from '../logger.ts';
import type { AttachmentFiles } from './attachment-files.ts';
import type { Database } from './database.ts';

export function removeExpiredRecords(database: Database): void {
  deleteExpiredSessions(database);
  deleteExpiredInvites(database);
  deleteOldAuditEntries(database);
  deleteOldUploads(database);
}

async function clean(database: Database, files: AttachmentFiles): Promise<void> {
  try {
    removeExpiredRecords(database);
    await deleteOrphanedFiles(database, files);
  } catch (error) {
    log('housekeeping_failed', describeError(error));
  }
}

export function scheduleHousekeeping(database: Database, files: AttachmentFiles): void {
  void clean(database, files);
  // unref: the timer must not keep the process alive during shutdown.
  setInterval(() => void clean(database, files), hour).unref();
}
