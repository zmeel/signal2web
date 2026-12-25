import { join } from 'node:path';
import { loadConfig, type Config } from './config.ts';
import { openDatabase, type Database } from './storage/database.ts';
import { WebAuthn } from './accounts/webauthn.ts';
import { Challenges } from './security/challenges.ts';
import { RateLimits } from './security/rate-limits.ts';

export interface AppContext {
  readonly config: Config;
  readonly database: Database;
  readonly webAuthn: WebAuthn;
  readonly rateLimits: RateLimits;
}

export function createAppContext(environment: NodeJS.ProcessEnv): AppContext {
  // New files, such as the database, are readable by the app's own user only.
  process.umask(0o077);
  const config = loadConfig(environment);
  return {
    config,
    database: openDatabase(join(config.dataDirectory, 'signal2web.db')),
    webAuthn: new WebAuthn(config.origin, new Challenges()),
    rateLimits: new RateLimits()
  };
}
