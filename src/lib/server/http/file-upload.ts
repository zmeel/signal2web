import type { RequestEvent } from '@sveltejs/kit';
import type { AppContext } from '../app-context.ts';
import { insertUpload, type StoredAttachment } from '../messaging/attachments.ts';
import { LimitError } from '../messaging/encrypt-to-disk.ts';
import { findSignalAccount } from '../messaging/signal-accounts.ts';
import { RequestError } from '../request-error.ts';
import { requireSession, respond } from './endpoint.ts';

type Store<Answer> = (
  context: AppContext,
  userId: string,
  source: AsyncIterable<Uint8Array>
) => Promise<{ readonly record: StoredAttachment; readonly answer: Answer }>;

/** Takes one file, as the raw request body, that will be part of a message. */
export function receiveUpload<Answer>(
  event: RequestEvent,
  store: Store<Answer>
): Promise<Response> {
  return respond(async () => {
    const { user } = requireSession(event);
    const { context } = event.locals;
    const { database, masterKey } = context;
    if (!findSignalAccount(database, masterKey, user.id)) throw new RequestError('not_found');
    const body = event.request.body ?? new Blob([]).stream();
    try {
      const { record, answer } = await store(context, user.id, body);
      insertUpload(database, record);
      return answer;
    } catch (error) {
      throw error instanceof LimitError ? new RequestError(error.reason) : error;
    }
  });
}
