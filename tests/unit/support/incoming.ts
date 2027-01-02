import type { SignalGateway, IncomingMessage } from '../../../src/lib/server/signal/gateway.ts';

const mira = { address: 'mira', name: 'Mira Test' };

let clock = Date.now();

export function incoming(changes: Partial<IncomingMessage> = {}): IncomingMessage {
  clock += 1000;
  const chat = { kind: 'direct', address: mira.address, title: mira.name } as const;
  return { chat, author: mira, sentAt: clock, text: 'Hello', attachments: [], ...changes };
}

export function incomingFile(id = 'file', size = 5) {
  return { id, name: 'secret-name.txt', contentType: 'text/plain', size };
}

const silentGateway = {
  subscribe: () => async () => {},
  send: async () => Date.now(),
  react: async () => {},
  deleteForEveryone: async () => {},
  confirmRead: async () => {},
  listContacts: async () => ({ contacts: [], isComplete: true }),
  readPhoto: async () => undefined,
  acceptIdentity: async () => {},
  deleteLeftovers: async () => {}
};

/** Serves the given files and remembers which originals were deleted. */
export function gatewayWithFiles(files: Record<string, Uint8Array>) {
  const deleted: string[] = [];
  const gateway: SignalGateway = {
    ...silentGateway,
    async *readAttachment(id) {
      const file = files[id];
      if (!file) throw new Error('missing');
      // Several uneven parts, like a real download.
      for (let start = 0; start < file.length; start += 50_000) {
        yield file.subarray(start, start + 50_000);
      }
    },
    async deleteAttachment(id) {
      deleted.push(id);
    }
  };
  return { gateway, deleted };
}
