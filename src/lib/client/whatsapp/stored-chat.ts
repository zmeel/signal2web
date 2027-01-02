import type {
  SealedWhatsAppChat,
  WhatsAppChatDetails,
  WhatsAppMessage
} from '#lib/shared/whatsapp.ts';
import type { KeyPair } from '../keys/key-pair.ts';
import { encryptFile } from '../history-import/seal.ts';
import { fetchAttachment } from '../messages/attachments.ts';
import { openSealed, parseSafely, requireSame } from '../messages/open-sealed.ts';

export interface StoredChat extends WhatsAppChatDetails {
  /** All its files together, in bytes. */
  readonly size: number;
}

export async function openStoredChat(
  { id, sealed, size }: SealedWhatsAppChat,
  keyPair: KeyPair
): Promise<StoredChat> {
  const details = await openSealed<WhatsAppChatDetails>(sealed, keyPair);
  requireSame(id, details.chatId);
  return { ...details, size };
}

function pipe(content: Blob, through: CompressionStream | DecompressionStream): Promise<Blob> {
  return new Response(content.stream().pipeThrough(through)).blob();
}

/** Makes the text about five times smaller, which matters every time that a chat is opened. */
export async function encryptMessages(messages: readonly WhatsAppMessage[]) {
  const text = new Blob([JSON.stringify(messages)]);
  return encryptFile(await pipe(text, new CompressionStream('gzip')));
}

export async function fetchMessages({ content }: StoredChat): Promise<WhatsAppMessage[]> {
  const compressed = await fetchAttachment(content);
  const text = await pipe(compressed, new DecompressionStream('gzip'));
  return parseSafely<WhatsAppMessage[]>(await text.text());
}
