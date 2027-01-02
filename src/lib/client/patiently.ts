import { ApiError, type ApiErrorCode } from './api.ts';

/** Leaves at least half of what the server allows for using the app in the meantime. */
const pause = 200;
/** An import can take hours, so it has to survive a short interruption. */
const retryDelays = [5_000, 15_000, 30_000, 60_000, 60_000];
const temporary: ReadonlySet<ApiErrorCode> = new Set([
  'unavailable',
  'unexpected',
  'too_many_requests'
]);

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/** For long work in the background, one request after the other. */
export async function patiently<Result>(request: () => Promise<Result>): Promise<Result> {
  await wait(pause);
  for (const delay of retryDelays) {
    try {
      return await request();
    } catch (error) {
      if (!(error instanceof ApiError) || !temporary.has(error.code)) throw error;
      await wait(delay);
    }
  }
  return request();
}
