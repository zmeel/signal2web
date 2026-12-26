import {
  HistoryImporter,
  type ImportTools
} from '../../../src/lib/client/history-import/history-importer.ts';
import { surveyExport, type Contact } from '../../../src/lib/client/history-import/overview.ts';
import { SignalExport } from '../../../src/lib/client/history-import/signal-export.ts';
import { readExportFolder } from '../../support/export-folder.ts';
import type { LinkedUser } from './app.ts';
import type { ImportApi } from '../../../src/lib/client/history-import/import-api.ts';
import type { AppContext } from '../../../src/lib/server/app-context.ts';
import {
  chatToImport,
  messageCompletion,
  messageImport,
  messageLookup,
  storedSelection
} from '../../../src/lib/server/http/schemas.ts';
import { insertUpload } from '../../../src/lib/server/messaging/attachments.ts';
import { storeEncrypted } from '../../../src/lib/server/messaging/encrypt-to-disk.ts';
import {
  completeMessages,
  readStored
} from '../../../src/lib/server/messaging/complete-messages.ts';
import {
  findImported,
  importChat,
  importMessages
} from '../../../src/lib/server/messaging/import-history.ts';
import { RequestError } from '../../../src/lib/server/request-error.ts';
import { ApiError } from '../../../src/lib/client/api.ts';

/** Passes everything on to the server's own functions, with the same checks as the endpoints. */
export function connect(context: AppContext, userId: string): ImportApi {
  return {
    createChat: async (chat) => importChat(context, userId, chatToImport.parse(chat)),
    findKnown: async (chatId, lookup) =>
      findImported(context, userId, chatId, messageLookup.parse(lookup)),
    async store(chatId, request) {
      const { address, messages } = messageImport.parse(request);
      return importMessages(context, { userId, chatId, address }, messages);
    },
    ...connectCompletion(context, userId),
    async upload(encrypted) {
      const record = await storeEncrypted(context, userId, encrypted.stream()).catch(refuse);
      insertUpload(context.database, record);
      return record.id;
    }
  };
}

function connectCompletion(
  context: AppContext,
  userId: string
): Pick<ImportApi, 'readStored' | 'complete'> {
  return {
    async readStored(chatId, request) {
      const { address, ids } = storedSelection.parse(request);
      return readStored(context, { userId, chatId, address }, ids);
    },
    async complete(chatId, request) {
      const { address, messages } = messageCompletion.parse(request);
      completeMessages(context, { userId, chatId, address }, messages);
    }
  };
}

/** What the browser would make of a file that is refused. */
function refuse(error: { reason?: 'too_large' | 'storage_full' }): never {
  throw error.reason ? new ApiError(new RequestError(error.reason).code) : error;
}

export const nora = { address: '11111111-aaaa-4aaa-8aaa-111111111111', name: 'Nora Quill' };
export const hikers = {
  kind: 'group',
  address: 'group.hikers',
  title: 'Weekend hikers'
} as const;
const contacts: Contact[] = [
  { kind: 'direct', address: 'own-address', title: 'Note to Self' },
  hikers
];

/** Imports everything in an export, like the page does when all chats are chosen. */
export async function runImport(
  context: AppContext,
  user: LinkedUser,
  files: readonly File[] = readExportFolder()
) {
  const source = await SignalExport.open(files);
  const overview = await surveyExport(source, contacts);
  const chosen = overview.chats.map((chat) => {
    return { ...chat, address: chat.address ?? chat.formerAddress };
  });
  const progress = { done: 0, added: 0, addedFiles: 0, missingFiles: 0 };
  const tools: ImportTools = { keyPair: user.keyPair, api: connect(context, user.id), progress };
  await new HistoryImporter({ source, overview, chosen }, tools).run();
  return progress;
}
