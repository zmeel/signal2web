import type { AttachmentContent } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { describeError, log } from '../logger.ts';
import type { IncomingAttachment } from '../signal/gateway.ts';
import type { StoredAttachment } from './attachments.ts';
import { encryptToDisk, LimitError } from './encrypt-to-disk.ts';

export interface ReceivedAttachment {
  readonly content: AttachmentContent;
  readonly record?: StoredAttachment;
}

/**
 * Encrypts one attachment to disk. A file that cannot be stored must not cost the
 * user the message itself, so the reason is recorded in its place.
 */
async function receiveAttachment(
  context: AppContext,
  userId: string,
  { id, name, contentType, size }: IncomingAttachment
): Promise<ReceivedAttachment> {
  const description = { name, contentType, size };
  try {
    const source = context.signal.readAttachment(id);
    const { file, record } = await encryptToDisk(context, userId, source);
    return { content: { ...description, stored: file }, record };
  } catch (error) {
    if (error instanceof LimitError) return { content: { ...description, missing: error.reason } };
    log('attachment_failed', describeError(error));
    return { content: { ...description, missing: 'unavailable' } };
  }
}

export async function receiveAttachments(
  context: AppContext,
  userId: string,
  attachments: readonly IncomingAttachment[]
): Promise<ReceivedAttachment[]> {
  const received: ReceivedAttachment[] = [];
  // One by one, so memory use stays low and the storage limit is counted correctly.
  for (const attachment of attachments) {
    received.push(await receiveAttachment(context, userId, attachment));
  }
  return received;
}

export async function discardAttachments(
  { attachmentFiles }: AppContext,
  attachments: readonly ReceivedAttachment[]
): Promise<void> {
  for (const { record } of attachments) {
    if (record) await attachmentFiles.delete(record.userId, record.id);
  }
}
