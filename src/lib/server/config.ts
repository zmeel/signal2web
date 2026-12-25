import { z } from 'zod';
import { TrustedProxies } from './security/client-address.ts';

type Environment = Readonly<Record<string, string | undefined>>;

const localHostnames = new Set(['localhost', '127.0.0.1']);

/** The web server would trust these from anyone, so a spoofed header could pass as real. */
const unsafeProxySettings = ['ADDRESS_HEADER', 'PROTOCOL_HEADER', 'HOST_HEADER', 'PORT_HEADER'];

function isSecureOrigin(value: string): boolean {
  const url = new URL(value);
  // Passkeys require HTTPS; browsers make an exception for local development.
  const isSecure = url.protocol === 'https:' || localHostnames.has(url.hostname);
  return isSecure && url.origin === value;
}

function isProxyList(value: string): boolean {
  try {
    return Boolean(new TrustedProxies(value));
  } catch {
    return false;
  }
}

const configSchema = z.object({
  ORIGIN: z
    .url({ protocol: /^https?$/, abort: true })
    .refine(
      isSecureOrigin,
      'must be an https origin without a path, like https://chat.example.com'
    ),
  DATA_DIR: z.string().min(1).default('/data'),
  MASTER_KEY_FILE: z.string().min(1).default('/run/secrets/master_key'),
  /** Empty means that the app works with invented accounts and messages only. */
  SIGNAL_API_URL: z.union([z.literal(''), z.url({ protocol: /^https?$/ })]).default(''),
  STORAGE_PER_USER_GB: z.coerce.number().positive().max(10_000).default(20),
  TRUSTED_PROXIES: z
    .string()
    .default('')
    .refine(isProxyList, 'must be a comma-separated list of IP addresses or CIDR ranges')
});

export interface Config {
  readonly origin: string;
  readonly dataDirectory: string;
  readonly masterKeyFile: string;
  /** Address of signal-cli-rest-api. Undefined for a demo server. */
  readonly signalApiUrl: string | undefined;
  /** Maximum size of all attachments of one user together, in bytes. */
  readonly storagePerUser: number;
  readonly trustedProxies: TrustedProxies;
}

function rejectUnsafeProxySettings(environment: Environment): void {
  const found = unsafeProxySettings.filter((name) => environment[name]);
  if (found.length > 0) throw new Error(`Remove unsupported settings: ${found.join(', ')}`);
}

function toConfig(settings: z.infer<typeof configSchema>): Config {
  return {
    origin: settings.ORIGIN,
    dataDirectory: settings.DATA_DIR,
    masterKeyFile: settings.MASTER_KEY_FILE,
    signalApiUrl: settings.SIGNAL_API_URL || undefined,
    storagePerUser: settings.STORAGE_PER_USER_GB * 1024 ** 3,
    trustedProxies: new TrustedProxies(settings.TRUSTED_PROXIES)
  };
}

/** Error messages name the setting but never repeat its value, which may be private. */
export function loadConfig(environment: Environment): Config {
  rejectUnsafeProxySettings(environment);
  const result = configSchema.safeParse(environment);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`
    );
    throw new Error(`Invalid configuration. ${problems.join('; ')}`);
  }
  return toConfig(result.data);
}
