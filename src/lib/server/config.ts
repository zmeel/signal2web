import { z } from 'zod';

type Environment = Readonly<Record<string, string | undefined>>;

const localHostnames = new Set(['localhost', '127.0.0.1']);

/** The adapter would trust these from anyone, so a spoofed header could pass as real. */
const unsafeProxySettings = ['ADDRESS_HEADER', 'PROTOCOL_HEADER', 'HOST_HEADER', 'PORT_HEADER'];

function isSecureOrigin(value: string): boolean {
  const url = new URL(value);
  // Passkeys require HTTPS; browsers make an exception for local development.
  const isSecure = url.protocol === 'https:' || localHostnames.has(url.hostname);
  return isSecure && url.origin === value;
}

const configSchema = z.object({
  ORIGIN: z
    .url({ protocol: /^https?$/, abort: true })
    .refine(isSecureOrigin, 'must be an https origin without a path, like https://chat.example.com')
});

export interface Config {
  readonly origin: string;
}

function rejectUnsafeProxySettings(environment: Environment): void {
  const found = unsafeProxySettings.filter((name) => environment[name]);
  if (found.length > 0) throw new Error(`Remove unsupported settings: ${found.join(', ')}`);
}

/** Error messages name the setting but never repeat its value, which may be secret. */
export function loadConfig(environment: Environment): Config {
  rejectUnsafeProxySettings(environment);
  const result = configSchema.safeParse(environment);
  if (!result.success) {
    const problems = result.error.issues.map(
      (issue) => `${issue.path.join('.')}: ${issue.message}`
    );
    throw new Error(`Invalid configuration. ${problems.join('; ')}`);
  }
  return { origin: result.data.ORIGIN };
}
