import type { RequestHandler } from './$types';

/** Public, so it reveals only that the process answers requests. */
export const GET: RequestHandler = () => new Response('ok');
