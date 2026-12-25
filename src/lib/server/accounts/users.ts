import { execute, queryAll, queryOne, type Database } from '../storage/database.ts';

export interface User {
  readonly id: string;
  readonly name: string;
  readonly isAdmin: boolean;
  readonly isDisabled: boolean;
  readonly isEnrolled: boolean;
  readonly createdAt: number;
}

interface UserRow {
  id: string;
  name: string;
  is_admin: number;
  is_disabled: number;
  is_enrolled: number;
  created_at: number;
}

const selectUsers = `
  SELECT id, name, is_admin, is_disabled, public_key IS NOT NULL AS is_enrolled, created_at
  FROM users`;

function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    isAdmin: row.is_admin === 1,
    isDisabled: row.is_disabled === 1,
    isEnrolled: row.is_enrolled === 1,
    createdAt: row.created_at
  };
}

export function findUser(database: Database, id: string): User | undefined {
  const row = queryOne<UserRow>(database, `${selectUsers} WHERE id = ?`, id);
  return row && toUser(row);
}

export function findUserByName(database: Database, name: string): User | undefined {
  const row = queryOne<UserRow>(database, `${selectUsers} WHERE name = ?`, name);
  return row && toUser(row);
}

export function listUsers(database: Database): User[] {
  return queryAll<UserRow>(database, `${selectUsers} ORDER BY name`).map(toUser);
}

export function insertUser(
  database: Database,
  user: { id: string; name: string; isAdmin: boolean }
): void {
  execute(
    database,
    'INSERT INTO users (id, name, is_admin, created_at) VALUES (?, ?, ?, ?)',
    user.id,
    user.name,
    user.isAdmin ? 1 : 0,
    Date.now()
  );
}

export function setUserDisabled(database: Database, id: string, isDisabled: boolean): void {
  execute(database, 'UPDATE users SET is_disabled = ? WHERE id = ?', isDisabled ? 1 : 0, id);
}

export function deleteUser(database: Database, id: string): void {
  execute(database, 'DELETE FROM users WHERE id = ?', id);
}
