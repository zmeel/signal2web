import http, { type IncomingMessage } from 'node:http';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { generateVAPIDKeys } from 'web-push';
import { expect, onTestFinished, test, vi } from 'vitest';
import { createSendPush } from '../../src/lib/server/notifications/send-push.ts';

interface Received {
  readonly headers: IncomingMessage['headers'];
  readonly path: string | undefined;
  readonly body: string;
}

/** Takes the place of a push service, and answers with the given status. */
async function startPushService(status: number): Promise<Received[]> {
  const received: Received[] = [];
  const server = http.createServer(async (request, response) => {
    const body = (await Array.fromAsync(request)).join('');
    received.push({ headers: request.headers, path: request.url, body });
    response.writeHead(status, { location: 'http://127.0.0.1:1/' }).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const redirect = ((options: object, onResponse: () => void) =>
    http.request({ ...options, hostname: '127.0.0.1', port }, onResponse)) as typeof https.request;
  const spy = vi.spyOn(https, 'request').mockImplementation(redirect);
  onTestFinished(() => {
    spy.mockRestore();
    server.close();
  });
  return received;
}

const sendPush = createSendPush('https://chat.example.com', generateVAPIDKeys());
const endpoint = 'https://fcm.googleapis.com/fcm/send/abc';

test('sends a signed signal without any content', async () => {
  const received = await startPushService(201);
  expect(await sendPush(endpoint)).toBe('sent');
  const [{ headers, path, body } = { headers: {}, path: '', body: '?' }] = received;
  expect({ path, body }).toEqual({ path: '/fcm/send/abc', body: '' });
  expect(headers.authorization).toMatch(/^vapid t=/);
  expect(headers).toMatchObject({ topic: 'new-message', urgency: 'high', ttl: '86400' });
});

test.each([404, 410])('recognises a subscription that has ended: %i', async (status) => {
  await startPushService(status);
  expect(await sendPush(endpoint)).toBe('gone');
});

test.each([302, 403, 429, 500])('reports a failure, and does not follow: %i', async (status) => {
  const received = await startPushService(status);
  await expect(sendPush(endpoint)).rejects.toThrow();
  expect(received).toHaveLength(1);
});
