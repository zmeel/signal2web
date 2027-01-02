import type { PhotoContent } from '../../shared/messages.ts';
import { findPublicKey } from '../accounts/key-wraps.ts';
import type { AppContext } from '../app-context.ts';
import { encodeBytes } from '../http/encoding.ts';
import { sealForUser } from '../security/sealing.ts';
import { throughSignal } from './outgoing.ts';

/**
 * The photo of a contact or group, sealed like everything else that the browser gets. The
 * app does not keep it, because the Signal service already does.
 */
export async function readSealedPhoto(
  context: AppContext,
  userId: string,
  address: string
): Promise<Uint8Array | undefined> {
  const publicKey = findPublicKey(context.database, userId);
  const read = (accountId: string) => context.signal.readPhoto(accountId, address);
  const image = await throughSignal(context, userId, read, 'signal_unavailable');
  if (!publicKey || !image) return undefined;
  const content: PhotoContent = { address, image: encodeBytes(image) };
  return sealForUser(publicKey, content);
}
