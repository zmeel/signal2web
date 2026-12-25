import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { insertUser, listUsers } from '../../src/lib/server/accounts/users.ts';
import { inTransaction, openDatabase, queryOne } from '../../src/lib/server/storage/database.ts';
import { openTestDatabase } from './support/accounts.ts';

test('overwrites deleted content', () => {
  const pragma = queryOne(openTestDatabase(), 'PRAGMA secure_delete');
  expect(pragma).toEqual({ secure_delete: 1 });
});

test('undoes everything when one step fails', () => {
  const database = openTestDatabase();
  const attempt = () =>
    inTransaction(database, () => {
      insertUser(database, { id: 'a', name: 'Alice', isAdmin: false });
      throw new Error('stop');
    });
  expect(attempt).toThrow('stop');
  expect(listUsers(database)).toEqual([]);
});

test('treats names as equal regardless of capitals', () => {
  const database = openTestDatabase();
  insertUser(database, { id: 'a', name: 'Alice', isAdmin: false });
  expect(() => insertUser(database, { id: 'b', name: 'ALICE', isAdmin: false })).toThrow();
});

test('keeps data between restarts and refuses a newer version', () => {
  const directory = mkdtempSync(join(tmpdir(), 'signal2web-test-'));
  const path = join(directory, 'test.db');
  try {
    const first = openDatabase(path);
    insertUser(first, { id: 'a', name: 'Alice', isAdmin: false });
    first.close();
    const second = openDatabase(path);
    expect(listUsers(second)).toHaveLength(1);
    second.exec('PRAGMA user_version = 999');
    second.close();
    expect(() => openDatabase(path)).toThrow(/newer version/);
  } finally {
    rmSync(directory, { recursive: true });
  }
});
