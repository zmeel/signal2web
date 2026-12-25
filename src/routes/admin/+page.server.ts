import { listAuditEntries } from '#lib/server/accounts/audit-log.ts';
import { listInvites } from '#lib/server/accounts/invites.ts';
import { listUsers } from '#lib/server/accounts/users.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals }) => {
  const { database } = locals.context;
  const users = listUsers(database);
  const names = new Map(users.map(({ id, name }) => [id, name]));
  const invites = listInvites(database).map(({ id, isAdmin, expiresAt, userId }) => ({
    id,
    isAdmin,
    expiresAt,
    userName: names.get(userId) ?? null
  }));
  return { users, invites, activity: listAuditEntries(database, 50) };
};
