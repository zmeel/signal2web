import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';
import { contentSecurityPolicy } from './src/lib/content-security-policy.ts';

export default defineConfig({
  plugins: [
    sveltekit({
      compilerOptions: { runes: true },
      adapter: adapter(),
      csp: { mode: 'nonce', directives: contentSecurityPolicy }
    })
  ],
  test: { include: ['tests/unit/**/*.test.ts'] }
});
