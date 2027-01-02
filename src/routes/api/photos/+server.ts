import { endpoint, requireSession } from '#lib/server/http/endpoint.ts';
import { chatAddress } from '#lib/server/http/schemas.ts';
import { readSealedPhoto } from '#lib/server/messaging/photos.ts';
import type { RequestHandler } from './$types';

/** Not a GET request, because then the address of a contact could end up in logs. */
export const POST: RequestHandler = endpoint(chatAddress, async (event, { address }) => {
  const { user } = requireSession(event);
  const photo = await readSealedPhoto(event.locals.context, user.id, address);
  if (!photo) return new Response(null, { status: 204 });
  const headers = { 'content-type': 'application/octet-stream' };
  return new Response(new Uint8Array(photo), { headers });
});
