import type { Handle, HandleServerError, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { createAppContext, type AppContext } from '#lib/server/app-context.ts';
import { guardRequest } from '#lib/server/http/request-guard.ts';
import { applySecurityHeaders } from '#lib/server/http/security-headers.ts';
import { scheduleExpiry } from '#lib/server/messaging/disappearing.ts';
import { DeviceLinking } from '#lib/server/messaging/device-linking.ts';
import { SignalConnections } from '#lib/server/messaging/signal-connections.ts';
import { describeError, log } from '#lib/server/logger.ts';
import type { SignalDevices } from '#lib/server/signal/gateway.ts';
import { refuseRoot } from '#lib/server/security/process-user.ts';
import { createId } from '#lib/server/security/tokens.ts';
import { toTheme } from '#lib/shared/theme.ts';
import { scheduleHousekeeping, scheduleLeftoverRemoval } from '#lib/server/storage/housekeeping.ts';

let context: AppContext;
let connections: SignalConnections;
let linking: DeviceLinking | undefined;

export const init: ServerInit = () => {
  if (!dev) refuseRoot(process.getuid?.());
  context = createAppContext(process.env);
  scheduleHousekeeping(context.database, context.attachmentFiles);
  scheduleExpiry(context);
  connections = new SignalConnections(context);
  connections.start();
  if (context.devices) connectDevices(context, context.devices);
  // Finishes what has arrived already. The web server handles the rest of the shutdown.
  process.once('SIGTERM', () => void connections.stop());
  log('started');
};

function connectDevices(current: AppContext, devices: SignalDevices): void {
  linking = new DeviceLinking(current, devices, connections);
  linking.removeUnknownAccounts().catch((error: unknown) => {
    log('signal_unavailable', describeError(error));
  });
  scheduleLeftoverRemoval(current.signal);
}

export const handle: Handle = async ({ event, resolve }) => {
  event.locals.connections = connections;
  event.locals.linking = linking;
  const refusal = await guardRequest(event, context);
  const theme = toTheme(event.cookies.get('theme'));
  const transformPageChunk = ({ html }: { html: string }) => html.replace('%theme%', theme);
  const response = refusal ?? (await resolve(event, { transformPageChunk }));
  applySecurityHeaders(response.headers);
  return response;
};

/** Users get a reference number; details go only to the server log. */
export const handleError: HandleServerError = ({ kind, error, event }) => {
  if (kind !== 'unknown') return undefined;
  const errorId = createId();
  log('request_failed', { errorId, route: event.route.id ?? '', ...describeError(error) });
  return { message: 'Something went wrong on the server.', errorId };
};
