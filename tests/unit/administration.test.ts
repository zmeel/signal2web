import { expect, test } from 'vitest';
import {
  changeUserDisabled,
  inviteUser,
  removeUser,
  resetUser
} from '../../src/lib/server/accounts/administration.ts';
import {
  deleteOldAuditEntries,
  listAuditEntries,
  recordAudit
} from '../../src/lib/server/accounts/audit-log.ts';
import { requireInvite } from '../../src/lib/server/accounts/invites.ts';
import { findPublicKey, listKeyWraps } from '../../src/lib/server/accounts/key-wraps.ts';
import { deletePasskey, listPasskeys } from '../../src/lib/server/accounts/passkeys.ts';
import { requireUserByRecoveryVerifier } from '../../src/lib/server/accounts/recovery.ts';
import { findUser } from '../../src/lib/server/accounts/users.ts';
import { inTransaction, queryOne } from '../../src/lib/server/storage/database.ts';
import { addTestUser, openTestDatabase } from './support/accounts.ts';

function setUp() {
  const database = openTestDatabase();
  const admin = addTestUser(database, 'Admin', true);
  const user = addTestUser(database, 'User');
  return { database, admin, user, by: { actorId: admin.id } };
}

test('a reset destroys every way to unlock or enter the account', () => {
  const { database, user, by } = setUp();
  resetUser(database, user.id, by);
  expect(findPublicKey(database, user.id)).toBeUndefined();
  expect(listKeyWraps(database, user.id)).toEqual([]);
  expect(listPasskeys(database, user.id)).toEqual([]);
  const { verifier } = user.keys.recovery;
  expect(() => requireUserByRecoveryVerifier(database, verifier)).toThrow('recovery_failed');
});

test('a second reset replaces the first invite', () => {
  const { database, user, by } = setUp();
  const first = resetUser(database, user.id, by);
  const second = resetUser(database, user.id, by);
  expect(() => requireInvite(database, first)).toThrow('invite_invalid');
  expect(requireInvite(database, second)).toMatchObject({ kind: 'reset', userId: user.id });
});

test('an administrator cannot lock themselves out', () => {
  const { database, admin, by } = setUp();
  expect(() => resetUser(database, admin.id, by)).toThrow('own_account');
  expect(() => removeUser(database, admin.id, by)).toThrow('own_account');
  expect(() => changeUserDisabled(database, admin.id, true, by)).toThrow('own_account');
  expect(findUser(database, admin.id)).toMatchObject({ isDisabled: false, isEnrolled: true });
});

test('a disabled user cannot recover the account', () => {
  const { database, user, by } = setUp();
  changeUserDisabled(database, user.id, true, by);
  const { verifier } = user.keys.recovery;
  expect(() => requireUserByRecoveryVerifier(database, verifier)).toThrow('recovery_failed');
});

test('deleting a user leaves no credentials behind but keeps the audit trail', () => {
  const { database, user, by } = setUp();
  removeUser(database, user.id, by);
  for (const table of ['passkeys', 'key_wraps', 'sessions']) {
    const sql = `SELECT count(*) AS total FROM ${table} WHERE user_id = ?`;
    expect(queryOne(database, sql, user.id)).toEqual({ total: 0 });
  }
  expect(listAuditEntries(database, 1)[0]).toMatchObject({ event: 'account_deleted' });
});

test('a user cannot remove the passkey of another user', () => {
  const { database, admin, user } = setUp();
  expect(deletePasskey(database, admin.id, user.passkeyId)).toBe(false);
  expect(listPasskeys(database, user.id)).toHaveLength(1);
});

test('an invite records whether the new user becomes an administrator', () => {
  const { database, by } = setUp();
  expect(requireInvite(database, inviteUser(database, false, by)).isAdmin).toBe(false);
  expect(requireInvite(database, inviteUser(database, true, by)).isAdmin).toBe(true);
});

test('a flood of failed attempts can neither fill the disk nor erase other traces', () => {
  const { database, user, by } = setUp();
  changeUserDisabled(database, user.id, true, by);
  inTransaction(database, () => {
    for (let count = 0; count < 10_050; count += 1) recordAudit(database, 'sign_in_failed', {});
  });
  deleteOldAuditEntries(database);
  const entries = listAuditEntries(database, 20_000);
  expect(entries).toHaveLength(10_001);
  expect(entries.at(-1)?.event).toBe('account_disabled');
});
