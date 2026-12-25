import type { RequestEvent } from '@sveltejs/kit';
import { expect, test } from 'vitest';
import { z } from 'zod';
import { endpoint } from '../../src/lib/server/http/endpoint.ts';

const schema = z.object({ text: z.string() });
const echo = endpoint<RequestEvent, { text: string }>(schema, (_, { text }) => ({ text }));

async function post(body: string, contentType = 'application/json'): Promise<number> {
  const headers = { 'content-type': contentType };
  const request = new Request('https://chat.example.com', { method: 'POST', headers, body });
  return (await echo({ request } as RequestEvent)).status;
}

test('accepts valid JSON only', async () => {
  expect(await post('{"text":"Zoë"}')).toBe(200);
  expect(await post('{"text":1}')).toBe(400);
  expect(await post('{"text":')).toBe(400);
  expect(await post('{"text":"a"}', 'text/plain')).toBe(400);
});

test('refuses a body that is far too large, although uploads may be larger', async () => {
  expect(await post(JSON.stringify({ text: 'a'.repeat(600_000) }))).toBe(400);
});
