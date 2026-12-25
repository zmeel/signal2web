import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';
import { createId, createToken, hashToken } from '../security/tokens.ts';
import { day, minute } from '../security/durations.ts';

export const sessionLifetime = 30 * day;
const idleLifetime = 7 * day;
const recentSignIn = 10 * minute;
/** Avoids a database write for every single request. */
const lastSeenPrecision = 5 * minute;

export interface Session {
  readonly id: string;
  readonly user: { readonly id: string; readonly name: string; readonly isAdmin: boolean };
  readonly lastSeenAt: number;
  readonly authenticatedAt: number;
}

export interface SessionSummary {
  readonly id: string;
  readonly device: string;
  readonly createdAt: number;
  readonly lastSeenAt: number;
}

interface SessionRow {
  id: string;
  user_id: string;
  name: string;
  is_admin: number;
  last_seen_at: number;
  authenticated_at: number;
}

export function createSession(
  database: Database,
  details: { userId: string; passkeyId: string; device: string }
): string {
  const token = createToken();
  const now = Date.now();
  execute(
    database,
    `INSERT INTO sessions
       (id, token_hash, user_id, passkey_id, device, created_at, last_seen_at, authenticated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ...[createId(), hashToken(token), details.userId, details.passkeyId, details.device],
    ...[now, now, now]
  );
  return token;
}

/** What makes a session valid, for a query that joins sessions and users. */
export const activeSessions = 'is_disabled = 0 AND sessions.created_at > ? AND last_seen_at > ?';

export function activeSessionLimits(): [number, number] {
  return [Date.now() - sessionLifetime, Date.now() - idleLifetime];
}

const selectValidSession = `
  SELECT sessions.id, user_id, name, is_admin, last_seen_at, authenticated_at
  FROM sessions JOIN users ON users.id = sessions.user_id
  WHERE token_hash = ? AND ${activeSessions}`;

export function findSession(database: Database, token: string): Session | undefined {
  const now = Date.now();
  const limits = activeSessionLimits();
  const row = queryOne<SessionRow>(database, selectValidSession, hashToken(token), ...limits);
  if (!row) return undefined;
  if (row.last_seen_at < now - lastSeenPrecision) touchSession(database, row.id, now);
  return {
    id: row.id,
    user: { id: row.user_id, name: row.name, isAdmin: row.is_admin === 1 },
    lastSeenAt: row.last_seen_at,
    authenticatedAt: row.authenticated_at
  };
}

function touchSession(database: Database, id: string, now: number): void {
  execute(database, 'UPDATE sessions SET last_seen_at = ? WHERE id = ?', now, id);
}

/** For connections that stay open: tells whether the session has been ended meanwhile. */
export function isSessionActive(database: Database, id: string): boolean {
  const sql = `SELECT 1 FROM sessions JOIN users ON users.id = user_id
               WHERE sessions.id = ? AND ${activeSessions}`;
  return queryOne(database, sql, id, ...activeSessionLimits()) !== undefined;
}

/** Sensitive changes need a fresh passkey check, so an unattended browser is not enough. */
export function isRecentlyAuthenticated(session: Session): boolean {
  return session.authenticatedAt > Date.now() - recentSignIn;
}

export function markAuthenticated(database: Database, id: string): void {
  execute(database, 'UPDATE sessions SET authenticated_at = ? WHERE id = ?', Date.now(), id);
}

export function listSessions(database: Database, userId: string): SessionSummary[] {
  const sql = `SELECT id, device, created_at AS createdAt, last_seen_at AS lastSeenAt
               FROM sessions WHERE user_id = ? ORDER BY last_seen_at DESC`;
  return queryAll(database, sql, userId);
}

export function deleteSession(database: Database, userId: string, id: string): boolean {
  return execute(database, 'DELETE FROM sessions WHERE id = ? AND user_id = ?', id, userId) > 0;
}

export function deleteOtherSessions(database: Database, userId: string, keepId: string): void {
  execute(database, 'DELETE FROM sessions WHERE user_id = ? AND id != ?', userId, keepId);
}

export function deleteAllSessions(database: Database, userId: string): void {
  execute(database, 'DELETE FROM sessions WHERE user_id = ?', userId);
}

export function deleteExpiredSessions(database: Database): void {
  const sql = 'DELETE FROM sessions WHERE created_at <= ? OR last_seen_at <= ?';
  execute(database, sql, Date.now() - sessionLifetime, Date.now() - idleLifetime);
}
