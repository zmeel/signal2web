import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';
import { createId, createToken, hashToken } from '../security/tokens.ts';
import { day } from '../security/durations.ts';
import { RequestError } from '../request-error.ts';

const lifetime = 3 * day;

export type InviteKind = 'signup' | 'reset';

export interface Invite {
  readonly id: string;
  readonly kind: InviteKind;
  readonly userId: string;
  readonly isAdmin: boolean;
  readonly expiresAt: number;
}

interface InviteRow {
  id: string;
  kind: InviteKind;
  user_id: string;
  is_admin: number;
  expires_at: number;
}

const selectInvites = 'SELECT id, kind, user_id, is_admin, expires_at FROM invites';

function toInvite(row: InviteRow): Invite {
  return {
    id: row.id,
    kind: row.kind,
    userId: row.user_id,
    isAdmin: row.is_admin === 1,
    expiresAt: row.expires_at
  };
}

function insertInvite(
  database: Database,
  invite: { kind: InviteKind; userId: string; isAdmin: boolean }
): string {
  const token = createToken();
  const now = Date.now();
  execute(
    database,
    `INSERT INTO invites (id, token_hash, kind, user_id, is_admin, created_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ...[createId(), hashToken(token), invite.kind, invite.userId],
    ...[invite.isAdmin ? 1 : 0, now, now + lifetime]
  );
  return token;
}

export function createSignupInvite(database: Database, isAdmin: boolean): string {
  return insertInvite(database, { kind: 'signup', userId: createId(), isAdmin });
}

export function createResetInvite(database: Database, userId: string): string {
  deleteInvitesForUser(database, userId);
  return insertInvite(database, { kind: 'reset', userId, isAdmin: false });
}

export function requireInvite(database: Database, token: string): Invite {
  const sql = `${selectInvites} WHERE token_hash = ? AND expires_at > ?`;
  const row = queryOne<InviteRow>(database, sql, hashToken(token), Date.now());
  if (!row) throw new RequestError('invite_invalid');
  return toInvite(row);
}

export function listInvites(database: Database): Invite[] {
  const sql = `${selectInvites} WHERE expires_at > ? ORDER BY created_at DESC`;
  return queryAll<InviteRow>(database, sql, Date.now()).map(toInvite);
}

export function deleteInvite(database: Database, id: string): boolean {
  return execute(database, 'DELETE FROM invites WHERE id = ?', id) > 0;
}

export function deleteInvitesForUser(database: Database, userId: string): void {
  execute(database, 'DELETE FROM invites WHERE user_id = ?', userId);
}

export function deleteExpiredInvites(database: Database): void {
  execute(database, 'DELETE FROM invites WHERE expires_at <= ?', Date.now());
}

/** The part after # is never sent to a server, so the token stays out of access logs. */
export function inviteLink(origin: string, token: string): string {
  return `${origin}/invite#${token}`;
}
