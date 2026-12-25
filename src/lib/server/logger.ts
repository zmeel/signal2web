import { WebPushError } from 'web-push';
import { SignalApiError } from './signal/signal-api-error.ts';

/**
 * The only way this app writes logs. Fields are limited to technical facts, so
 * message content, names and secrets have no place to end up by accident.
 */
interface LogFields {
  errorId?: string;
  errorName?: string;
  /** Code locations only; the error's message could quote private data. */
  errorLocation?: string[];
  route?: string;
  /** One of a few fixed words. */
  reason?: string;
}

export type LogEvent =
  | 'started'
  | 'proxy_not_trusted'
  | 'request_failed'
  | 'message_failed'
  | 'expiry_failed'
  | 'send_failed'
  | 'signal_unavailable'
  | 'linking_failed'
  | 'attachment_failed'
  | 'notification_failed'
  | 'housekeeping_failed';

export function log(event: LogEvent, fields: LogFields = {}): void {
  const entry = { time: new Date().toISOString(), event, ...fields };
  process.stdout.write(`${JSON.stringify(entry)}\n`);
}

function describeReason(error: Error): LogFields {
  if (error instanceof SignalApiError) return { reason: error.reason };
  if (error instanceof WebPushError) return { reason: `status ${error.statusCode}` };
  return {};
}

/** Keeps the "at …" lines of a stack trace and drops the message above them. */
export function describeError(error: unknown): LogFields {
  if (!(error instanceof Error)) return { errorName: typeof error };
  const lines = error.stack?.split('\n').map((line) => line.trim()) ?? [];
  const errorLocation = lines.filter((line) => /^at .+:\d+:\d+\)?$/.test(line)).slice(0, 8);
  return { errorName: error.name, ...describeReason(error), errorLocation };
}
