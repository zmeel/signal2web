import { randomBytes } from 'node:crypto';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { KeyPair } from '../../../src/lib/client/keys/key-pair.ts';
import { createKeyPair } from '../../../src/lib/client/keys/key-pair.ts';
import { insertSignalAccount } from '../../../src/lib/server/messaging/signal-accounts.ts';
import { setPublicKey } from '../../../src/lib/server/accounts/key-wraps.ts';
import { createAppContext, type AppContext } from '../../../src/lib/server/app-context.ts';
import type { DemoGateway } from '../../../src/lib/server/signal/demo-gateway.ts';
import { addTestUser } from './accounts.ts';

/** Tests run without a connection to Signal, so there always is a demo. */
export type DemoContext = AppContext & { readonly demo: DemoGateway };

export interface TestApp {
  readonly context: DemoContext;
  readonly directory: string;
  readonly environment: Record<string, string>;
}

/** A complete app with its own temporary folder, removed after the test. */
export function createTestApp(settings: Record<string, string> = {}): TestApp {
  const directory = mkdtempSync(join(tmpdir(), 'signal2web-test-'));
  const keyFile = join(directory, 'master.key');
  writeFileSync(keyFile, randomBytes(32).toString('base64'));
  const environment = {
    ORIGIN: 'https://chat.example.com',
    DATA_DIR: directory,
    MASTER_KEY_FILE: keyFile,
    ...settings
  };
  const context = createAppContext(environment as unknown as NodeJS.ProcessEnv) as DemoContext;
  onTestFinished(async () => {
    context.database.close();
    await rm(directory, { recursive: true });
  });
  return { context, directory, environment };
}

export interface LinkedUser {
  readonly id: string;
  readonly passkeyId: string;
  readonly accountId: string;
  readonly keyPair: KeyPair;
}

export async function addLinkedUser(context: AppContext, name: string): Promise<LinkedUser> {
  const { database, masterKey } = context;
  const { id, passkeyId } = addTestUser(database, name);
  const keyPair = await createKeyPair();
  setPublicKey(database, id, keyPair.publicKey);
  const accountId = `demo:${name}`;
  insertSignalAccount(database, masterKey, { userId: id, accountId });
  return { id, passkeyId, accountId, keyPair };
}
