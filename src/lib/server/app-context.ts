import { join } from 'node:path';
import { WebAuthn } from './accounts/webauthn.ts';
import { loadConfig, type Config } from './config.ts';
import { EarlyReceipts } from './messaging/early-receipts.ts';
import { LiveUpdates } from './messaging/live-updates.ts';
import { Notifications } from './notifications/notifications.ts';
import { loadPushKey } from './notifications/push-key.ts';
import { createSendPush } from './notifications/send-push.ts';
import { Challenges } from './security/challenges.ts';
import { MasterKey } from './security/master-key.ts';
import { RateLimits } from './security/rate-limits.ts';
import { DemoGateway } from './signal/demo-gateway.ts';
import type { SignalDevices, SignalGateway } from './signal/gateway.ts';
import { RestGateway } from './signal/rest/rest-gateway.ts';
import { AttachmentFiles } from './storage/attachment-files.ts';
import { openDatabase, type Database } from './storage/database.ts';
import { requireMatchingMasterKey } from './storage/master-key-check.ts';

export interface AppContext {
  readonly config: Config;
  readonly database: Database;
  readonly masterKey: MasterKey;
  readonly attachmentFiles: AttachmentFiles;
  /** Kept apart, because these files stay when the Signal account is unlinked. */
  readonly whatsappFiles: AttachmentFiles;
  readonly webAuthn: WebAuthn;
  readonly rateLimits: RateLimits;
  readonly liveUpdates: LiveUpdates;
  readonly earlyReceipts: EarlyReceipts;
  readonly notifications: Notifications;
  /** What browsers need for a subscription. */
  readonly pushPublicKey: string;
  readonly signal: SignalGateway;
  /** Only when the server is connected to Signal. */
  readonly devices: SignalDevices | undefined;
  /** Only when it is not: the same service as "signal", with the extras of the demo. */
  readonly demo: DemoGateway | undefined;
}

type SignalServices = Pick<AppContext, 'signal' | 'devices' | 'demo'>;

function createSignalServices(apiUrl: string | undefined): SignalServices {
  if (apiUrl) {
    const service = new RestGateway(apiUrl);
    return { signal: service, devices: service, demo: undefined };
  }
  const demo = new DemoGateway();
  return { signal: demo, devices: undefined, demo };
}

function createNotifications(origin: string, database: Database, masterKey: MasterKey) {
  const key = loadPushKey(database, masterKey);
  const send = createSendPush(origin, key);
  const notifications = new Notifications({ database, masterKey }, send);
  return { notifications, pushPublicKey: key.publicKey };
}

export function createAppContext(environment: NodeJS.ProcessEnv): AppContext {
  // New files, such as the database, are readable by the app's own user only.
  process.umask(0o077);
  const config = loadConfig(environment);
  const masterKey = new MasterKey(config.masterKeyFile);
  const database = openDatabase(join(config.dataDirectory, 'signal2web.db'));
  requireMatchingMasterKey(database, masterKey);
  return {
    config,
    database,
    masterKey,
    attachmentFiles: new AttachmentFiles(config.dataDirectory, 'attachments'),
    whatsappFiles: new AttachmentFiles(config.dataDirectory, 'whatsapp'),
    webAuthn: new WebAuthn(config.origin, new Challenges()),
    rateLimits: new RateLimits(),
    liveUpdates: new LiveUpdates(),
    earlyReceipts: new EarlyReceipts(),
    ...createNotifications(config.origin, database, masterKey),
    ...createSignalServices(config.signalApiUrl)
  };
}
