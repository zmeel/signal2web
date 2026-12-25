import { randomBytes } from 'node:crypto';
import { buffer } from 'node:stream/consumers';
import { expect, test } from 'vitest';
import { SignalApiError } from '../../src/lib/server/signal/signal-api-error.ts';
import { RestGateway } from '../../src/lib/server/signal/rest/rest-gateway.ts';
import { contact, hikers, joost, mira, own, startFakeApi } from './support/signal-service.ts';

async function setUp() {
  const { api, url } = await startFakeApi();
  api.accounts = [own];
  return { api, gateway: new RestGateway(url) };
}

async function* inParts(content: Uint8Array, size: number) {
  for (let start = 0; start < content.length; start += size) {
    yield content.subarray(start, start + size);
  }
}

test('sends a reply with files, whatever their names and sizes', async () => {
  const { api, gateway } = await setUp();
  const files = [randomBytes(10_001), new Uint8Array(0)];
  const name = `na"me';/(1)é.png`;
  const attachments = files.map((file) => {
    return { name, contentType: 'image/png', content: inParts(file, 1000) };
  });
  const quote = { author: undefined, sentAt: 900, text: 'Earlier' };
  const message = { chatAddress: mira.aci, text: 'Look "here"', quote, attachments };
  const sentAt = await gateway.send(own.aci, message);
  expect(sentAt).toBeGreaterThan(Date.now() - 60_000);
  const { base64_attachments: sent, ...body } = api.sent('/v2/send')[0]?.body ?? {};
  const quoted = { quote_author: own.aci, quote_timestamp: 900, quote_message: 'Earlier' };
  expect(body).toMatchObject({ number: own.aci, recipients: [mira.aci], ...quoted });
  expect(body).toMatchObject({ message: 'Look "here"', notify_self: false });
  const start = `data:image/png;filename*=utf-8''na%22me%27%3B_%281%29%C3%A9.png;base64,`;
  const expected = files.map((file) => start + Buffer.from(file).toString('base64'));
  expect(sent).toEqual(expected);
});

test('a made-up file type cannot change the request', async () => {
  const { api, gateway } = await setUp();
  const file = { name: 'a', contentType: 'x"],"number":"y', content: inParts(randomBytes(1), 1) };
  const message = { chatAddress: mira.aci, text: '', quote: undefined, attachments: [file] };
  await gateway.send(own.aci, message);
  const { number, base64_attachments: sent } = api.sent('/v2/send')[0]?.body ?? {};
  expect(number).toBe(own.aci);
  expect(sent).toEqual([expect.stringMatching(/^data:application\/octet-stream;/)]);
});

test('sends reactions, deletions, read confirmations and accepted identities', async () => {
  const { api, gateway } = await setUp();
  const target = { author: undefined, sentAt: 900 };
  const reaction = { chatAddress: hikers, target, emoji: '👍', isRemoved: true };
  await gateway.react(own.aci, reaction);
  await gateway.deleteForEveryone(own.aci, hikers, 900);
  await gateway.confirmRead(own.aci, [{ author: mira.aci, sentAt: 900 }]);
  await gateway.acceptIdentity(own.aci, mira.aci);
  expect(api.requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
    `DELETE /v1/reactions/${own.aci}`,
    `DELETE /v1/remote-delete/${own.aci}`,
    `POST /v1/receipts/${own.aci}`,
    `PUT /v1/identities/${own.aci}/trust/${mira.aci}`
  ]);
  expect(api.requests[0]?.body).toMatchObject({ recipient: hikers, target_author: own.aci });
});

test('lists people and groups that can be written to', async () => {
  const { api, gateway } = await setUp();
  const profile = { given_name: 'Mira', lastname: 'Profile' };
  api.contacts = [
    contact(own, 'Me'),
    contact(mira, '', { profile }),
    contact(joost, 'Blocked', { blocked: true })
  ];
  api.groups = [
    { id: hikers, name: '', blocked: false, member: true },
    { id: 'group.left', name: 'Left', blocked: false, member: false }
  ];
  const { contacts, isComplete } = await gateway.listContacts(own.aci);
  expect(isComplete).toBe(true);
  expect(contacts).toEqual([
    { kind: 'direct', address: own.aci, title: 'Note to Self' },
    { kind: 'direct', address: mira.aci, title: 'Mira Profile' },
    { kind: 'group', address: hikers, title: 'Unnamed group' }
  ]);
});

test('explains failures without repeating private details', async () => {
  const { api, gateway } = await setUp();
  const send = () => gateway.deleteForEveryone(own.aci, mira.aci, 900);
  const failures: [number, string, string][] = [
    [400, 'Unable to complete request due to untrusted recipient keys', 'untrusted_identity'],
    [400, `Failed to send message to ${mira.number}`, 'refused'],
    [500, 'Broken', 'unavailable']
  ];
  for (const [status, explanation, reason] of failures) {
    api.answers.set('/v1/remote-delete', [status, { error: explanation }]);
    await expect(send()).rejects.toEqual(new SignalApiError(reason as 'refused'));
  }
  api.stop();
  await expect(new RestGateway('http://127.0.0.1:9').listAccounts()).rejects.toThrow('unavailable');
});

test('reads and deletes files, and never leaves the folder for files', async () => {
  const { api, gateway } = await setUp();
  api.files.set('photo.jpg', new Uint8Array([1, 2, 3]));
  expect([...(await buffer(gateway.readAttachment('photo.jpg')))]).toEqual([1, 2, 3]);
  await gateway.deleteAttachment('photo.jpg');
  // Gone already, and one that never could be downloaded.
  await gateway.deleteAttachment('photo.jpg');
  await gateway.deleteAttachment('');
  expect(api.files.size).toBe(0);
  for (const id of ['', '.', '..']) {
    await expect(buffer(gateway.readAttachment(id))).rejects.toThrow('refused');
  }
  await gateway
    .readAttachment('../accounts')
    .next()
    .catch(() => {});
  expect(api.requests.at(-1)?.path).toBe('/v1/attachments/../accounts');
});

test('removes forgotten files only when they stay behind', async () => {
  const { api, gateway } = await setUp();
  api.files.set('preview.jpg', new Uint8Array(1));
  await gateway.deleteLeftovers();
  expect(api.files.size).toBe(1);
  api.files.set('new.jpg', new Uint8Array(1));
  await gateway.deleteLeftovers();
  expect([...api.files.keys()]).toEqual(['new.jpg']);
});

test('shows people when only the groups cannot be loaded', async () => {
  const { api, gateway } = await setUp();
  api.contacts = [contact(mira, 'Mira')];
  api.answers.set('/v1/groups', [400, { error: 'Broken' }]);
  const { contacts } = await gateway.listContacts(own.aci);
  expect(contacts.map(({ title }) => title)).toEqual(['Note to Self', 'Mira']);
  api.answers.set('/v1/contacts', [400, { error: 'Broken' }]);
  await expect(new RestGateway(api.address).listContacts(own.aci)).rejects.toThrow('refused');
});
