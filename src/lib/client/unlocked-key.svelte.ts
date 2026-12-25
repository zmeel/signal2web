import type { KeyPair } from './keys/key-pair.ts';

/**
 * Holds the private key while the page is open. It is never written to browser
 * storage, so closing or reloading the page locks the history again.
 */
export const unlockedKey = $state<{ current: KeyPair | undefined }>({ current: undefined });
