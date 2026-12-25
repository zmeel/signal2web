import type { AppContext } from '../app-context.ts';
import type { Enrolment } from '../http/schemas.ts';
import { RequestError } from '../request-error.ts';
import { inTransaction } from '../storage/database.ts';
import { recordAudit } from './audit-log.ts';
import { replaceCredentials, type NewPasskey } from './enrolment.ts';
import { deleteInvite, requireInvite, type Invite } from './invites.ts';
import { mixesAlphabets } from './lookalike-names.ts';
import { requireRecoveryKeys, requireUserByRecoveryVerifier } from './recovery.ts';
import { findUser, findUserByName, insertUser } from './users.ts';

export interface EnrolledUser {
  readonly userId: string;
  readonly passkeyId: string;
}

/** Ties a registration to one invite or account, so its challenge fits nothing else. */
export function enrolmentPurpose(userId: string): string {
  return `enrol:${userId}`;
}

export function requireInvitedName({ database }: AppContext, invite: Invite, name: string): string {
  if (invite.kind === 'signup') {
    if (mixesAlphabets(name)) throw new RequestError('name_mixes_alphabets');
    if (findUserByName(database, name)) throw new RequestError('name_taken');
    return name;
  }
  const user = findUser(database, invite.userId);
  if (!user || user.isDisabled) throw new RequestError('invite_invalid');
  return user.name;
}

async function verifyNewPasskey(
  { webAuthn }: AppContext,
  userId: string,
  { registration, passkeyName: name }: Enrolment
): Promise<NewPasskey> {
  const credential = await webAuthn.verifyRegistration(registration, enrolmentPurpose(userId));
  if (!credential) throw new RequestError('invalid_request');
  return { credential, name };
}

export async function enrolWithInvite(
  context: AppContext,
  { token, name, enrolment }: { token: string; name: string; enrolment: Enrolment },
  clientAddress: string
): Promise<EnrolledUser> {
  const { database } = context;
  const { userId } = requireInvite(database, token);
  const passkey = await verifyNewPasskey(context, userId, enrolment);
  inTransaction(database, () => {
    // Looked up again, because it may have been used or revoked in the meantime.
    const invite = requireInvite(database, token);
    const finalName = requireInvitedName(context, invite, name);
    const isNew = invite.kind === 'signup';
    if (isNew) insertUser(database, { id: userId, name: finalName, isAdmin: invite.isAdmin });
    replaceCredentials(database, userId, passkey, enrolment);
    deleteInvite(database, invite.id);
    const event = isNew ? 'account_created' : 'account_enrolled_again';
    recordAudit(database, event, { actorId: userId, subjectId: userId, clientAddress });
  });
  return { userId, passkeyId: passkey.credential.id };
}

export async function enrolWithRecoveryCode(
  context: AppContext,
  { verifier, enrolment }: { verifier: string; enrolment: Enrolment },
  clientAddress: string
): Promise<EnrolledUser> {
  const { database } = context;
  const { id: userId } = requireUserByRecoveryVerifier(database, verifier);
  const passkey = await verifyNewPasskey(context, userId, enrolment);
  inTransaction(database, () => {
    requireUserByRecoveryVerifier(database, verifier);
    const { publicKey } = requireRecoveryKeys(database, userId);
    // A different key pair would make all stored history unreadable.
    if (!Buffer.from(publicKey).equals(enrolment.publicKey)) {
      throw new RequestError('invalid_request');
    }
    replaceCredentials(database, userId, passkey, enrolment);
    const details = { actorId: userId, subjectId: userId, clientAddress };
    recordAudit(database, 'account_recovered', details);
  });
  return { userId, passkeyId: passkey.credential.id };
}
