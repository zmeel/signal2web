import type { ImportApi } from '../../../src/lib/client/history-import/import-api.ts';
import type { AppContext } from '../../../src/lib/server/app-context.ts';
import {
  chatToImport,
  messageImport,
  messageLookup
} from '../../../src/lib/server/http/schemas.ts';
import { insertUpload } from '../../../src/lib/server/messaging/attachments.ts';
import { storeEncrypted } from '../../../src/lib/server/messaging/encrypt-to-disk.ts';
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
    async upload(encrypted) {
      const record = await storeEncrypted(context, userId, encrypted.stream()).catch(refuse);
      insertUpload(context.database, record);
      return record.id;
    }
  };
}

/** What the browser would make of a file that is refused. */
function refuse(error: { reason?: 'too_large' | 'storage_full' }): never {
  throw error.reason ? new ApiError(new RequestError(error.reason).code) : error;
}
