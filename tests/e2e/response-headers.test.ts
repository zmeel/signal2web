import { expect, test } from './support/test.ts';

test('forbids caching and framing', async ({ request }) => {
  const headers = (await request.get('/login')).headers();
  expect(headers['cache-control']).toBe('no-store');
  expect(headers['cdn-cache-control']).toBe('no-store');
  expect(headers['x-frame-options']).toBe('DENY');
});

test('sends a strict content security policy', async ({ request }) => {
  const policy = (await request.get('/login')).headers()['content-security-policy'];
  expect(policy).toContain("default-src 'none'");
  expect(policy).toContain("require-trusted-types-for 'script'");
  expect(policy).not.toContain("'unsafe-inline'");
  expect(policy).not.toContain("'unsafe-eval'");
});

test('also protects refusals and errors', async ({ request }) => {
  const missing = await request.get('/does-not-exist');
  expect(missing.status()).toBe(404);
  expect(missing.headers()['cache-control']).toBe('no-store');
  const refused = await request.get('/api/account/keys');
  expect(refused.status()).toBe(401);
  expect(refused.headers()['cache-control']).toBe('no-store');
});

for (const origin of ['https://attacker.example', '']) {
  test(`rejects changes from origin "${origin}"`, async ({ request }) => {
    const headers = { origin };
    const response = await request.post('/api/auth/login/options', { headers });
    expect(response.status()).toBe(403);
  });
}

test('limits how often recovery can be attempted', async ({ request }) => {
  const headers = { origin: 'http://localhost:4173', 'x-forwarded-for': '192.0.2.99' };
  const data = { verifier: 'x'.repeat(43) };
  const attempt = () => request.post('/api/auth/recovery/options', { headers, data });
  for (let count = 0; count < 30; count += 1) {
    const response = await attempt();
    if (response.status() !== 429) continue;
    expect(Number(response.headers()['retry-after'])).toBeGreaterThan(0);
    return;
  }
  throw new Error('Recovery attempts were never limited');
});
