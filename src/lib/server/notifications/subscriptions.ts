import { activeSessions, activeSessionLimits } from '../accounts/sessions.ts';
import type { MasterKey } from '../security/master-key.ts';
import { execute, inTransaction, queryAll, queryOne, type Database } from '../storage/database.ts';

export interface Subscription {
  readonly sessionId: string;
  /** The secret address of one browser at its push service. */
  readonly endpoint: string;
}

interface SubscriptionRow {
  session_id: string;
  encrypted_endpoint: Uint8Array;
}

function endpointContext(sessionId: string): string {
  return `push-endpoint/${sessionId}`;
}

/** A browser belongs to the last session that asked, and a session has one browser. */
export function saveSubscription(
  database: Database,
  masterKey: MasterKey,
  { sessionId, endpoint }: Subscription
): void {
  const fingerprint = masterKey.fingerprint('push-endpoint', endpoint);
  const encrypted = masterKey.encrypt(endpoint, endpointContext(sessionId));
  inTransaction(database, () => {
    deleteSubscription(database, sessionId);
    execute(database, 'DELETE FROM push_subscriptions WHERE endpoint_fingerprint = ?', fingerprint);
    const sql = 'INSERT INTO push_subscriptions VALUES (?, ?, ?)';
    execute(database, sql, sessionId, fingerprint, encrypted);
  });
}

export function deleteSubscription(database: Database, sessionId: string): void {
  execute(database, 'DELETE FROM push_subscriptions WHERE session_id = ?', sessionId);
}

export function hasSubscription(database: Database, sessionId: string): boolean {
  const sql = 'SELECT 1 FROM push_subscriptions WHERE session_id = ?';
  return queryOne(database, sql, sessionId) !== undefined;
}

/** Only of sessions that are still valid, so notifications end when a session does. */
export function listSubscriptions(
  database: Database,
  masterKey: MasterKey,
  userId: string
): Subscription[] {
  const sql = `SELECT session_id, encrypted_endpoint
               FROM push_subscriptions JOIN sessions ON sessions.id = session_id
                 JOIN users ON users.id = user_id
               WHERE user_id = ? AND ${activeSessions}`;
  const rows = queryAll<SubscriptionRow>(database, sql, userId, ...activeSessionLimits());
  return rows.map(({ session_id: sessionId, encrypted_endpoint: encrypted }) => ({
    sessionId,
    endpoint: masterKey.decrypt(encrypted, endpointContext(sessionId))
  }));
}
