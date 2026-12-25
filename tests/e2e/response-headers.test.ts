import { expect, test } from '@playwright/test';

test('forbids caching and framing', async ({ request }) => {
  const headers = (await request.get('/')).headers();
  expect(headers['cache-control']).toBe('no-store');
  expect(headers['cdn-cache-control']).toBe('no-store');
  expect(headers['x-frame-options']).toBe('DENY');
});

test('sends a strict content security policy', async ({ request }) => {
  const policy = (await request.get('/')).headers()['content-security-policy'];
  expect(policy).toContain("default-src 'none'");
  expect(policy).toContain("require-trusted-types-for 'script'");
  expect(policy).not.toContain('unsafe-inline');
  expect(policy).not.toContain('unsafe-eval');
});

test('also protects error responses', async ({ request }) => {
  const response = await request.get('/does-not-exist');
  expect(response.status()).toBe(404);
  expect(response.headers()['cache-control']).toBe('no-store');
});

test('rejects form submissions from another site', async ({ request }) => {
  const response = await request.post('/', {
    headers: { origin: 'https://attacker.example' },
    form: { any: 'value' }
  });
  expect(response.status()).toBe(403);
});
