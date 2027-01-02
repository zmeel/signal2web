import type { SealedWhatsAppChat, WhatsAppChatUpdate } from '#lib/shared/whatsapp.ts';
import { callApi, uploadFile } from '../api.ts';
import { patiently } from '../patiently.ts';

/** What this needs from the server. */
export interface WhatsAppApi {
  list(): Promise<readonly SealedWhatsAppChat[]>;
  /** Returns the ID of a chat that nobody sees until it is saved. */
  start(): Promise<string>;
  /** Returns the ID of the file. */
  upload(chatId: string, encrypted: Blob): Promise<string>;
  save(chatId: string, update: WhatsAppChatUpdate): Promise<void>;
  delete(chatId: string): Promise<void>;
}

const root = '/api/whatsapp/chats';

export const whatsAppApi: WhatsAppApi = {
  async list() {
    return (await callApi<{ chats: SealedWhatsAppChat[] }>('GET', root)).chats;
  },
  async start() {
    return (await patiently(() => callApi<{ id: string }>('POST', root))).id;
  },
  async upload(chatId, encrypted) {
    const upload = () => uploadFile<{ id: string }>(`${root}/${chatId}/files`, encrypted);
    return (await patiently(upload)).id;
  },
  async save(chatId, update) {
    await patiently(() => callApi('PUT', `${root}/${chatId}`, update));
  },
  async delete(chatId) {
    await callApi('DELETE', `${root}/${chatId}`);
  }
};
