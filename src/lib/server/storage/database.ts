import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { migrations } from './migrations.ts';

export type Database = DatabaseSync;

export function openDatabase(path: string): Database {
  const database = new DatabaseSync(path, { enableForeignKeyConstraints: true, timeout: 5000 });
  database.exec('PRAGMA journal_mode = WAL');
  // Deleted content is overwritten with zeros instead of lingering in free pages.
  database.exec('PRAGMA secure_delete = ON');
  migrate(database);
  return database;
}

function migrate(database: Database): void {
  inTransaction(database, () => {
    const current = queryOne<{ user_version: number }>(database, 'PRAGMA user_version');
    const version = current?.user_version ?? 0;
    if (version > migrations.length) {
      throw new Error('The database was created by a newer version of Signal2Web.');
    }
    for (const migration of migrations.slice(version)) database.exec(migration);
    database.exec(`PRAGMA user_version = ${migrations.length}`);
  });
}

/** Either everything inside happens or nothing does. The work must not be asynchronous. */
export function inTransaction<Result>(database: Database, work: () => Result): Result {
  // IMMEDIATE takes the write lock first, so checks inside cannot go stale.
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}

export function queryOne<Row>(
  database: Database,
  sql: string,
  ...values: SQLInputValue[]
): Row | undefined {
  return database.prepare(sql).get(...values) as Row | undefined;
}

export function queryAll<Row>(database: Database, sql: string, ...values: SQLInputValue[]): Row[] {
  return database.prepare(sql).all(...values) as Row[];
}

/** Returns how many rows changed. */
export function execute(database: Database, sql: string, ...values: SQLInputValue[]): number {
  return Number(database.prepare(sql).run(...values).changes);
}
