import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { buffer } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import { WebSocketServer, type WebSocket } from 'ws';

interface Account {
  readonly number: string;
  readonly aci: string;
}

export interface RecordedRequest {
  readonly method: string;
  readonly path: string;
  readonly body: Record<string, unknown>;
}

type Answer = readonly [status: number, body?: unknown];

/** Behaves like signal-cli-rest-api, as far as the app uses it, with invented accounts. */
export class FakeSignalApi {
  accounts: Account[] = [];
  contacts: Record<string, unknown>[] = [];
  groups: Record<string, unknown>[] = [];
  /** By the address of a person or group. */
  readonly photos = new Map<string, Uint8Array>();
  readonly files = new Map<string, Uint8Array>();
  readonly requests: RecordedRequest[] = [];
  /** Lets a test replace the answer to requests whose path starts with the key. */
  readonly answers = new Map<string, Answer>();
  readonly #sockets = new Map<string, WebSocket>();
  readonly #server = createServer((request, response) => void this.#handle(request, response));
  /** How long collecting contacts takes, in milliseconds. */
  contactDelay = 0;
  address = '';
  #lastSentAt = Date.now();

  async start(port = 0, host = '127.0.0.1'): Promise<string> {
    const webSockets = new WebSocketServer({ server: this.#server });
    webSockets.on('connection', (socket, { url = '' }) => {
      const account = decodeURIComponent(url.split('/').at(-1) ?? '');
      this.#sockets.set(account, socket);
      socket.on('close', () => this.#sockets.delete(account));
    });
    await new Promise<void>((resolve) => this.#server.listen(port, host, resolve));
    this.address = `http://${host}:${(this.#server.address() as AddressInfo).port}`;
    return this.address;
  }

  stop(): void {
    for (const socket of this.#sockets.values()) socket.terminate();
    this.#server.close();
  }

  isListening(account: string): boolean {
    return this.#sockets.has(account);
  }

  disconnect(account: string): void {
    this.#sockets.get(account)?.terminate();
  }

  deliver(account: string, envelope: object, extra: object = {}): void {
    this.#sockets.get(account)?.send(JSON.stringify({ account, envelope, ...extra }));
  }

  sent(path: string): RecordedRequest[] {
    return this.requests.filter((request) => request.path.startsWith(path));
  }

  async #handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const { method = '', url = '' } = request;
    const text = (await buffer(request)).toString();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : {};
    const path = decodeURIComponent(new URL(url, 'http://fake').pathname);
    this.requests.push({ method, path, body });
    if (path.startsWith('/v1/contacts')) await wait(this.contactDelay);
    const fixed = [...this.answers].find(([start]) => path.startsWith(start))?.[1];
    const [status, answer] = fixed ?? this.#answer(method, path);
    response.writeHead(status);
    response.end(answer instanceof Uint8Array ? answer : JSON.stringify(answer));
  }

  #answer(method: string, path: string): Answer {
    const [, , resource, id = ''] = path.split('/');
    if (path === '/v2/send') return [201, [{ timestamp: String(++this.#lastSentAt) }]];
    if (resource === 'accounts') return [200, this.accounts];
    if (path.endsWith('/avatar')) return this.#answerPhoto(path);
    if (resource === 'contacts') return [200, this.contacts];
    if (resource === 'groups') return [200, this.groups];
    if (resource === 'attachments') return this.#answerFile(method, id);
    if (resource === 'devices') return this.#removeAccount(id);
    if (resource === 'qrcodelink') return [200, { device_link_uri: linkUri }];
    return [204];
  }

  /** With a different status for people than for groups, like the real service. */
  #answerPhoto(path: string): Answer {
    const photo = this.photos.get(path.split('/')[4] ?? '');
    if (photo) return [200, photo];
    return [path.startsWith('/v1/groups') ? 404 : 400, { error: 'No avatar found.' }];
  }

  #answerFile(method: string, id: string): Answer {
    if (!id) return [200, [...this.files.keys()]];
    const file = this.files.get(id);
    if (!file) return [404, { error: 'No attachment with that name found' }];
    if (method === 'GET') return [200, file];
    this.files.delete(id);
    return [204];
  }

  #removeAccount(id: string): Answer {
    this.accounts = this.accounts.filter(({ aci, number }) => aci !== id && number !== id);
    return [204];
  }
}

export const linkUri = 'sgnl://linkdevice?uuid=invented&pub_key=invented';
