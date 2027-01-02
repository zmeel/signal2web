import { z } from 'zod';
import type { ReadMessage } from '../../../shared/messages.ts';
import { describeError, log } from '../../logger.ts';
import { second } from '../../security/durations.ts';
import type {
  ContactList,
  IncomingEvent,
  MessageToSend,
  ReactionToSend,
  SignalDevices,
  SignalGateway
} from '../gateway.ts';
import { SignalApiError } from '../signal-api-error.ts';
import { ApiClient, longTimeout } from './api-client.ts';
import { Directory } from './directory.ts';
import { createMessageBody } from './message-body.ts';
import { payloadSchema } from './payload-schema.ts';
import { Receiver } from './receiver.ts';
import { findUnusedFiles, Translator } from './translator.ts';

const accountsSchema = z.array(z.object({ number: z.string(), aci: z.string().nullish() }));
const sentSchema = z.array(z.object({ timestamp: z.coerce.number().int().positive() })).length(1);

/** The name that Signal shows in the user's list of linked devices. */
const deviceName = 'Signal2Web';

interface ServiceAccount {
  /** Signal's permanent identifier, which stays the same when the number changes. */
  readonly id: string;
  readonly number: string;
}

/** Connects to Signal through signal-cli-rest-api. */
export class RestGateway implements SignalGateway, SignalDevices {
  readonly #api: ApiClient;
  readonly #directory: Directory;
  #leftovers: ReadonlySet<string> = new Set();

  constructor(baseUrl: string) {
    this.#api = new ApiClient(baseUrl);
    this.#directory = new Directory(this.#api);
  }

  subscribe(accountId: string, onEvent: (event: IncomingEvent) => void): () => Promise<void> {
    let number = '';
    // Looking up names takes time, so everything waits for its turn to stay in order.
    let queue = Promise.resolve();
    const findUrl = async () => {
      number = (await this.#findAccount(accountId)).number;
      // The service reports messages under the number, if the account has one.
      return this.#api.url(['v1', 'receive', number || accountId]);
    };
    const onData = (data: string) => {
      queue = queue.then(() => this.#receive({ id: accountId, number }, data, onEvent));
    };
    this.#directory.prepare(accountId, (contacts) => {
      queue = queue.then(() => onEvent({ type: 'names', contacts }));
    });
    const receiver = new Receiver({ findUrl, onData });
    return async () => {
      await receiver.stop();
      await queue;
    };
  }

  /** One message that cannot be understood must not stop the ones behind it. */
  async #receive(
    { id, number }: ServiceAccount,
    data: string,
    onEvent: (event: IncomingEvent) => void
  ): Promise<void> {
    try {
      const payload = payloadSchema.parse(JSON.parse(data));
      // The service filters by account already, but mixing up users would be too serious.
      if (payload.account !== (number || id)) return;
      const translator = new Translator(id, number, this.#directory);
      const events = await translator.translate(payload);
      for (const event of events) onEvent(event);
      for (const file of findUnusedFiles(payload, events)) await this.deleteAttachment(file);
    } catch (error) {
      log('message_failed', describeError(error));
    }
  }

  async send(accountId: string, message: MessageToSend): Promise<number> {
    const [sent] = await this.#api.read(
      {
        method: 'POST',
        path: ['v2', 'send'],
        body: createMessageBody(accountId, message),
        timeout: longTimeout
      },
      sentSchema
    );
    if (!sent) throw new SignalApiError('refused');
    return sent.timestamp;
  }

  async react(accountId: string, reaction: ReactionToSend): Promise<void> {
    const { chatAddress, target, emoji, isRemoved } = reaction;
    await this.#api.send({
      method: isRemoved ? 'DELETE' : 'POST',
      path: ['v1', 'reactions', accountId],
      body: {
        recipient: chatAddress,
        reaction: emoji,
        target_author: target.author ?? accountId,
        timestamp: target.sentAt
      }
    });
  }

  async deleteForEveryone(accountId: string, chatAddress: string, sentAt: number): Promise<void> {
    const body = { recipient: chatAddress, timestamp: sentAt };
    await this.#api.send({ method: 'DELETE', path: ['v1', 'remote-delete', accountId], body });
  }

  /** The service takes one message at a time. */
  async confirmRead(accountId: string, messages: readonly ReadMessage[]): Promise<void> {
    for (const { author, sentAt } of messages) {
      const body = { receipt_type: 'read', recipient: author, timestamp: sentAt };
      await this.#api.send({ method: 'POST', path: ['v1', 'receipts', accountId], body });
    }
  }

  listContacts(accountId: string): Promise<ContactList> {
    return this.#directory.contacts(accountId);
  }

  async readPhoto(accountId: string, address: string): Promise<Uint8Array | undefined> {
    const path = await this.#directory.photoPath(accountId, address);
    if (!path) return undefined;
    try {
      const response = await this.#api.send({ method: 'GET', path });
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (error instanceof SignalApiError && error.reason === 'missing') return undefined;
      throw error;
    }
  }

  async acceptIdentity(accountId: string, address: string): Promise<void> {
    const path = ['v1', 'identities', accountId, 'trust', address];
    await this.#api.send({ method: 'PUT', path, body: { trust_all_known_keys: true } });
  }

  async *readAttachment(id: string): AsyncGenerator<Uint8Array> {
    const path = ['v1', 'attachments', id];
    const { body } = await this.#api.send({ method: 'GET', path, timeout: longTimeout });
    if (body) yield* body;
  }

  async deleteAttachment(id: string): Promise<void> {
    // An attachment that could not be downloaded has no ID, and nothing to delete.
    if (!id) return;
    try {
      await this.#api.send({ method: 'DELETE', path: ['v1', 'attachments', id] });
    } catch (error) {
      const isGone = error instanceof SignalApiError && error.reason === 'missing';
      if (!isGone) throw error;
    }
  }

  /**
   * signal-cli also saves previews of links and quoted pictures. What was already there
   * the previous time no longer belongs to a message that is still being handled.
   */
  async deleteLeftovers(): Promise<void> {
    const request = { method: 'GET', path: ['v1', 'attachments'] } as const;
    const found = new Set(await this.#api.read(request, z.array(z.string())));
    for (const id of found.intersection(this.#leftovers)) await this.deleteAttachment(id);
    this.#leftovers = found;
  }

  async startLinking(): Promise<string> {
    const schema = z.object({ device_link_uri: z.string().startsWith('sgnl://linkdevice?') });
    const path = ['v1', 'qrcodelink', 'raw'];
    const query = { device_name: deviceName };
    const request = { method: 'GET', path, query, timeout: 45 * second } as const;
    return (await this.#api.read(request, schema)).device_link_uri;
  }

  async listAccounts(): Promise<string[]> {
    return (await this.#listAccounts()).map(({ id }) => id);
  }

  async removeAccount(accountId: string): Promise<void> {
    const path = ['v1', 'devices', accountId, 'local-data'];
    await this.#api.send({ method: 'DELETE', path, body: { ignore_registered: true } });
    this.#directory.forget(accountId);
  }

  async #listAccounts(): Promise<ServiceAccount[]> {
    const request = { method: 'GET', path: ['v1', 'accounts'] } as const;
    const accounts = await this.#api.read(request, accountsSchema);
    return accounts.flatMap(({ aci, number }) => (aci ? { id: aci.toLowerCase(), number } : []));
  }

  async #findAccount(accountId: string): Promise<ServiceAccount> {
    const account = (await this.#listAccounts()).find(({ id }) => id === accountId);
    if (!account) throw new SignalApiError('refused');
    return account;
  }
}
