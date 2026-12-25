import { deleteOldAuditEntries } from '../accounts/audit-log.ts';
import { deleteExpiredInvites } from '../accounts/invites.ts';
import { deleteExpiredSessions } from '../accounts/sessions.ts';
import { hour } from '../security/durations.ts';
import type { Database } from './database.ts';

export function removeExpiredRecords(database: Database): void {
  deleteExpiredSessions(database);
  deleteExpiredInvites(database);
  deleteOldAuditEntries(database);
}

export function scheduleHousekeeping(database: Database): void {
  removeExpiredRecords(database);
  // unref: the timer must not keep the process alive during shutdown.
  setInterval(() => removeExpiredRecords(database), hour).unref();
}
