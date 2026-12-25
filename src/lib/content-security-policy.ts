import type { Config } from '@sveltejs/kit/vite';

type Directives = NonNullable<NonNullable<Config['csp']>['directives']>;

/**
 * Everything is blocked unless listed here. SvelteKit adds a fresh nonce for its
 * own scripts and styles to each page, so 'unsafe-inline' is never needed.
 */
export const contentSecurityPolicy: Directives = {
  'default-src': ['none'],
  // libsodium is WebAssembly. This permits compiling that, but not JavaScript's eval.
  'script-src': ['self', 'wasm-unsafe-eval'],
  'style-src': ['self'],
  // Allows exactly one style attribute: SvelteKit's visually hidden element that
  // announces page changes to screen readers. A browser test fails if it changes.
  'style-src-attr': ['unsafe-hashes', 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo='],
  // Decrypted attachments are shown from in-memory blob URLs.
  'img-src': ['self', 'blob:'],
  'media-src': ['blob:'],
  'font-src': ['self'],
  'connect-src': ['self'],
  'manifest-src': ['self'],
  'worker-src': ['self'],
  'base-uri': ['none'],
  'form-action': ['self'],
  'frame-ancestors': ['none'],
  'require-trusted-types-for': ['script'],
  'trusted-types': ['svelte-trusted-html', 'service-worker']
};
