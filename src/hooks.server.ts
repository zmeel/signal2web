import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { dev } from '$app/env';
import { loadConfig } from '#lib/server/config.ts';
import { applySecurityHeaders } from '#lib/server/security-headers.ts';
import { refuseRoot } from '#lib/server/process-user.ts';

export const init: ServerInit = () => {
  if (dev) return;
  refuseRoot(process.getuid?.());
  loadConfig(process.env);
};

export const handle: Handle = async ({ event, resolve }) => {
  const response = await resolve(event);
  applySecurityHeaders(response.headers);
  return response;
};
