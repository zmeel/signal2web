import type { ReceiptContent, ReceiptCounts, SealedMessage } from '#lib/shared/messages.ts';
import { callApi } from '../api.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import { openSealed, requireSame } from './open-sealed.ts';

/** How far a message of the user got. In a group, one person who read it is enough. */
export type Progress = 'sent' | 'received' | 'read';

export function progressOf({ received, read }: ReceiptCounts): Progress {
  if (read > 0) return 'read';
  return received > 0 ? 'received' : 'sent';
}

/** In words, for who cannot see the mark or does not know it. */
export function describeReceipts(counts: ReceiptCounts): string {
  const { received, read } = counts;
  const progress = progressOf(counts);
  if (progress === 'sent') return 'Sent';
  if (received === 1) return progress === 'read' ? 'Read' : 'Delivered';
  return read > 0 ? `Read by ${read} of ${received}` : `Delivered to ${received}`;
}

/** Who received and read a message, most recent first. Fetched only when somebody asks. */
export async function fetchReceipts(
  messageId: SealedMessage['id'],
  keyPair: KeyPair
): Promise<ReceiptContent[]> {
  const path = `/api/messages/${messageId}/receipts`;
  const { receipts } = await callApi<{ receipts: string[] }>('GET', path);
  const opened = await Promise.all(
    receipts.map((sealed) => openSealed<ReceiptContent>(sealed, keyPair))
  );
  for (const receipt of opened) requireSame(messageId, receipt.messageId);
  return opened.toSorted((a, b) => b.at - a.at);
}
