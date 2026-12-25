import { openChat, openMessage } from '../../../src/lib/client/messages/open-sealed.ts';
import type { AppContext } from '../../../src/lib/server/app-context.ts';
import { listChats } from '../../../src/lib/server/messaging/chats.ts';
import { listMessages } from '../../../src/lib/server/messaging/messages.ts';
import type { LinkedUser } from './app.ts';

/** Opens everything a user has stored, like their browser would. Newest first. */
export async function readBack({ database }: AppContext, { id, keyPair }: LinkedUser) {
  const chats = await Promise.all(listChats(database, id).map((chat) => openChat(chat, keyPair)));
  const { messages: sealed } = listMessages(database, id, { size: 100 });
  return { chats, messages: await Promise.all(sealed.map((one) => openMessage(one, keyPair))) };
}
