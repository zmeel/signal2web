import { execute, queryAll, type Database } from '../storage/database.ts';
import { day } from '../security/durations.ts';

const retention = 90 * day;
/** Anyone can cause these, so they must not be able to fill the disk. */
const maximumFailures = 10_000;

/** A fixed list: free text could smuggle private content into the trail. */
export type AuditEvent =
  | 'invite_created'
  | 'invite_revoked'
  | 'account_created'
  | 'account_reset'
  | 'account_enrolled_again'
  | 'account_recovered'
  | 'account_disabled'
  | 'account_enabled'
  | 'account_deleted'
  | 'signed_in'
  | 'signed_out'
  | 'sign_in_failed'
  | 'recovery_failed'
  | 'session_revoked'
  | 'passkey_added'
  | 'passkey_removed'
  | 'recovery_code_replaced'
  | 'passphrase_changed'
  | 'pin_set'
  | 'pin_removed'
  | 'pin_blocked'
  | 'signal_linked'
  | 'signal_linked_again'
  | 'signal_linking_failed'
  | 'signal_unlinked';

export interface AuditDetails {
  /** Who did it; absent when unknown, or when done on the server's command line. */
  readonly actorId?: string;
  /** Whose account it concerns. */
  readonly subjectId?: string;
  readonly clientAddress?: string;
}

export interface AuditEntry {
  readonly id: number;
  readonly happenedAt: number;
  readonly event: AuditEvent;
  readonly actorName: string | null;
  readonly subjectName: string | null;
  readonly clientAddress: string | null;
}

export function recordAudit(database: Database, event: AuditEvent, details: AuditDetails): void {
  execute(
    database,
    `INSERT INTO audit_events (happened_at, event, actor_id, subject_id, client_address)
     VALUES (?, ?, ?, ?, ?)`,
    Date.now(),
    event,
    details.actorId ?? null,
    details.subjectId ?? null,
    details.clientAddress ?? null
  );
}

const selectEntries = `
  SELECT entry.id, entry.happened_at AS happenedAt, entry.event,
         actor.name AS actorName, subject.name AS subjectName,
         entry.client_address AS clientAddress
  FROM audit_events AS entry
  LEFT JOIN users AS actor ON actor.id = entry.actor_id
  LEFT JOIN users AS subject ON subject.id = entry.subject_id`;

export function listAuditEntries(database: Database, limit: number): AuditEntry[] {
  return queryAll(database, `${selectEntries} ORDER BY entry.id DESC LIMIT ?`, limit);
}

export function listAuditEntriesAbout(
  database: Database,
  userId: string,
  limit: number
): AuditEntry[] {
  const sql = `${selectEntries} WHERE entry.subject_id = ? ORDER BY entry.id DESC LIMIT ?`;
  return queryAll(database, sql, userId, limit);
}

export function deleteOldAuditEntries(database: Database): void {
  execute(database, 'DELETE FROM audit_events WHERE happened_at < ?', Date.now() - retention);
  // Only the failures: otherwise, causing many of them would erase all other traces.
  const failures = `SELECT id FROM audit_events
                    WHERE event IN ('sign_in_failed', 'recovery_failed')`;
  const sql = `DELETE FROM audit_events
               WHERE id IN (${failures} ORDER BY id DESC LIMIT -1 OFFSET ?)`;
  execute(database, sql, maximumFailures);
}
