import type { AppContext } from '#lib/server/app-context.ts';
import type { DeviceLinking } from '#lib/server/messaging/device-linking.ts';
import type { SignalConnections } from '#lib/server/messaging/signal-connections.ts';
import type { Session } from '#lib/server/accounts/sessions.ts';

declare global {
  namespace App {
    interface Locals {
      context: AppContext;
      connections: SignalConnections;
      /** Undefined on a demo server. */
      linking: DeviceLinking | undefined;
      clientAddress: string;
      session: Session | undefined;
    }

    interface PageState {
      /** The opened chat. Not in the address, where a proxy could log it. */
      chatId?: string;
      showsArchivedMessages?: boolean;
      /** The media, files and links of the opened chat, from Signal or WhatsApp, one step after the chat itself. */
      showsShared?: boolean;
      /** The opened chat from WhatsApp, which is on a page of its own. */
      whatsAppChatId?: string;
    }

    interface Error {
      message: string;
      errorId?: string;
    }
  }
}

export {};
