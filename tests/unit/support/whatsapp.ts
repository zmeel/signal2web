import { ApiError } from '../../../src/lib/client/api.ts';
import { ChatExport } from '../../../src/lib/client/whatsapp/chat-export.ts';
import { ChatImporter, type ChosenExport } from '../../../src/lib/client/whatsapp/chat-importer.ts';
import { openStoredChat, type StoredChat } from '../../../src/lib/client/whatsapp/stored-chat.ts';
import type { WhatsAppApi } from '../../../src/lib/client/whatsapp/whatsapp-api.ts';
import type { AppContext } from '../../../src/lib/server/app-context.ts';
import { whatsAppChat } from '../../../src/lib/server/http/schemas.ts';
import { LimitError } from '../../../src/lib/server/messaging/encrypt-to-disk.ts';
import {
  addWhatsAppFile,
  deleteWhatsAppChat,
  listWhatsAppChats,
  saveWhatsAppChat,
  startWhatsAppChat
} from '../../../src/lib/server/whatsapp/chats.ts';
import { makeExport } from '../../support/whatsapp-export.ts';
import type { LinkedUser } from './app.ts';

/** Passes everything on to the server's own functions, with the same checks as the endpoints. */
export function connectWhatsApp(context: AppContext, userId: string): WhatsAppApi {
  const { database } = context;
  return {
    list: async () => listWhatsAppChats(database, userId),
    start: async () => startWhatsAppChat(database, userId),
    upload: (chatId, encrypted) =>
      addWhatsAppFile(context, userId, chatId, encrypted.stream()).catch((error: unknown) => {
        throw error instanceof LimitError ? new ApiError(error.reason) : error;
      }),
    save: (chatId, update) => saveWhatsAppChat(context, userId, chatId, whatsAppChat.parse(update)),
    delete: (chatId) => deleteWhatsAppChat(context, userId, chatId)
  };
}

export function openExport(
  content: BlobPart = makeExport(),
  name = 'WhatsApp Chat - Roeiclub.zip'
): Promise<ChatExport> {
  return ChatExport.open(new File([content], name));
}

export async function prepareImport(
  context: AppContext,
  user: LinkedUser,
  changes: Partial<ChosenExport> = {}
): Promise<ChatImporter> {
  const source = changes.source ?? (await openExport());
  const chosen = { title: 'Roeiclub', ownName: 'Mira Zandstra', replaces: null };
  const api = connectWhatsApp(context, user.id);
  const tools = { publicKey: user.keyPair.publicKey, api, onprogress: () => undefined };
  return new ChatImporter({ ...chosen, ...changes, source }, tools);
}

export async function addChat(
  context: AppContext,
  user: LinkedUser,
  changes?: Partial<ChosenExport>
): Promise<void> {
  await (await prepareImport(context, user, changes)).run();
}

export function readChats(context: AppContext, user: LinkedUser): Promise<StoredChat[]> {
  const sealed = listWhatsAppChats(context.database, user.id);
  return Promise.all(sealed.map((chat) => openStoredChat(chat, user.keyPair)));
}
