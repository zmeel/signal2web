import { defineConfig, devices } from '@playwright/test';

const origin = 'http://localhost:4173';

export default defineConfig({
  testDir: 'tests/e2e',
  forbidOnly: Boolean(process.env['CI']),
  use: { baseURL: origin },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } }
  ],
  webServer: {
    // Tests run against the production build, because the strict CSP only fully applies there.
    command: 'node build',
    url: `${origin}/healthz`,
    reuseExistingServer: !process.env['CI'],
    env: { ORIGIN: origin, HOST: '127.0.0.1', PORT: '4173' }
  }
});
