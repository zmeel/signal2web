import type {
  ChatToImport,
  MessageCompletion,
  MessageImport,
  MessageLookup,
  StoredSelection
} from '#lib/shared/history-import.ts';
import type { SealedMessage } from '#lib/shared/messages.ts';
import { ApiError, callApi, uploadFile, type ApiErrorCode } from '../api.ts';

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

/** Leaves at least half of what the server allows for using the app in the meantime. */
const pause = 200;
/** An import can take hours, so it has to survive a short interruption. */
const retryDelays = [5_000, 15_000, 30_000, 60_000, 60_000];
const temporary: ReadonlySet<ApiErrorCode> = new Set([
  'unavailable',
  'unexpected',
  'too_many_requests'
]);

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function patiently<Result>(request: () => Promise<Result>): Promise<Result> {
  await wait(pause);
  for (const delay of retryDelays) {
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof ApiError) || !temporary.has(error.code)) throw error;
      await wait(delay);
    }
  }
  return request();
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
