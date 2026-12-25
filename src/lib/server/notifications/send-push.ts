import { sendNotification, WebPushError } from 'web-push';
import { day, minute } from '../security/durations.ts';
import type { PushKey } from './push-key.ts';

/** "gone" means that this browser does not want notifications any more. */
export type PushResult = 'sent' | 'gone';

export type SendPush = (endpoint: string) => Promise<PushResult>;

/** What push services answer for a subscription that has ended. */
const finalAnswers = new Set([404, 410]);

/** Push services want a way to reach the sender, and refuse addresses without HTTPS. */
function toSubject(origin: string): string {
  return origin.startsWith('https:') ? origin : 'https://localhost.invalid';
}

/**
 * Sends a signal without any content: not even that would be private from the push
 * service, because the length and the moment of a message already say something.
 */
export function createSendPush(origin: string, key: PushKey): SendPush {
  const options = {
    vapidDetails: { subject: toSubject(origin), ...key },
    // Only the newest of several notifications waits for a browser that is offline.
    topic: 'new-message',
    urgency: 'high',
    TTL: day / 1000,
    timeout: minute / 6
  } as const;
  return async (endpoint) => {
    try {
      // The keys are for encrypting content, and there is none.
      await sendNotification({ endpoint, keys: { p256dh: '', auth: '' } }, null, options);
      return 'sent';
    } catch (error) {
      if (error instanceof WebPushError && finalAnswers.has(error.statusCode)) return 'gone';
      throw error;
    }
  };
}
