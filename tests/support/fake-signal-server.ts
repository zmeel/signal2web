/** Runs the imitation of Signal in a container, with an extra port to control it from a test. */
import { createServer, type IncomingMessage } from 'node:http';
import { json } from 'node:stream/consumers';
import { FakeSignalApi } from './fake-signal-api.ts';

export interface Control {
  /** Scans the QR code with the phone of this account. */
  readonly scan?: { readonly number: string; readonly aci: string };
  readonly contacts?: Record<string, unknown>[];
  /** Makes collecting contacts slow, in milliseconds. */
  readonly contactDelay?: number;
  readonly deliver?: {
    readonly account: string;
    readonly envelope: object;
    readonly extra?: object;
  };
  /** Unlinks a device, like on the phone. */
  readonly forget?: string;
}

const api = new FakeSignalApi();

function apply({ scan, contacts, contactDelay, deliver, forget }: Control): void {
  if (contactDelay !== undefined) api.contactDelay = contactDelay;
  if (scan) api.accounts = [...api.accounts, scan];
  if (contacts) api.contacts = contacts;
  if (deliver) api.deliver(deliver.account, deliver.envelope, deliver.extra);
  if (forget) api.accounts = api.accounts.filter(({ aci }) => aci !== forget);
}

async function control(request: IncomingMessage) {
  if (request.method === 'POST') apply((await json(request)) as Control);
  return api.requests;
}

createServer((request, response) => {
  void control(request).then((requests) => response.end(JSON.stringify(requests)));
}).listen(8081);
await api.start(8080, '0.0.0.0');
