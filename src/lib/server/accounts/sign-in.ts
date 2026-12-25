import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import type { AppContext } from '../app-context.ts';
import { RequestError } from '../request-error.ts';
import { findPasskey, recordPasskeyUse } from './passkeys.ts';
import { findUser } from './users.ts';

/**
 * Checks a passkey response. Every failure looks the same from outside, so nobody
 * can learn which passkeys or accounts exist.
 */
export async function authenticate(
  { database, webAuthn }: AppContext,
  response: AuthenticationResponseJSON
): Promise<{ userId: string; passkeyId: string }> {
  const passkey = findPasskey(database, response.id);
  if (!passkey) throw new RequestError('sign_in_failed');
  const counter = await webAuthn.verifyAuthentication(response, passkey.credential);
  const user = findUser(database, passkey.userId);
  if (counter === undefined || !user || user.isDisabled) throw new RequestError('sign_in_failed');
  recordPasskeyUse(database, response.id, counter);
  return { userId: user.id, passkeyId: response.id };
}
