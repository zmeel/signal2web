import type {
  ChatToImport,
  MessageCompletion,
  MessageImport,
  MessageLookup,
  StoredSelection
} from '#lib/shared/history-import.ts';
import type { SealedMessage } from '#lib/shared/messages.ts';
import { callApi, uploadFile } from '../api.ts';
import { patiently } from '../patiently.ts';

/** What the import needs from the server. */
export interface ImportApi {
  /** Returns the ID of the chat, which is another one if it existed already. */
  createChat(chat: ChatToImport): Promise<string>;
  findKnown(chatId: string, lookup: MessageLookup): Promise<readonly (string | null)[]>;
  /** Returns how many messages were new. */
  store(chatId: string, messages: MessageImport): Promise<number>;
  /** Leaves out what is gone in the meantime. */
  readStored(chatId: string, selection: StoredSelection): Promise<readonly SealedMessage[]>;
  /** Replaces messages, unless they changed after they were read. */
  complete(chatId: string, messages: MessageCompletion): Promise<void>;
  /** Returns the ID of the file. */
  upload(encrypted: Blob): Promise<string>;
}

const root = '/api/import';

export const importApi: ImportApi = {
  async createChat(chat) {
    const create = () => callApi<{ chatId: string }>('POST', `${root}/chats`, chat);
    return (await patiently(create)).chatId;
  },
  async findKnown(chatId, lookup) {
    const path = `${root}/chats/${chatId}/lookup`;
    const find = () => callApi<{ ids: (string | null)[] }>('POST', path, lookup);
    return (await patiently(find)).ids;
  },
  async store(chatId, messages) {
    const path = `${root}/chats/${chatId}/messages`;
    const store = () => callApi<{ stored: number }>('POST', path, messages);
    return (await patiently(store)).stored;
  },
  async readStored(chatId, selection) {
    const path = `${root}/chats/${chatId}/stored`;
    const read = () => callApi<{ messages: SealedMessage[] }>('POST', path, selection);
    return (await patiently(read)).messages;
  },
  async complete(chatId, messages) {
    const path = `${root}/chats/${chatId}/completion`;
    await patiently(() => callApi('POST', path, messages));
  },
  async upload(encrypted) {
    const upload = () => uploadFile<{ id: string }>(`${root}/files`, encrypted);
    return (await patiently(upload)).id;
  }
};
