import type { RecordedRequest } from '../../support/fake-signal-api.ts';
import type { Control } from '../../support/fake-signal-server.ts';

const controlUrl = 'http://127.0.0.1:4175';

/** Plays the part of the phone, and of Signal itself. */
export async function control(command: Control): Promise<void> {
  await fetch(controlUrl, { method: 'POST', body: JSON.stringify(command) });
}

/** Everything the app asked Signal to do so far. */
export async function sentToSignal(path: string): Promise<RecordedRequest[]> {
  const response = await fetch(controlUrl);
  const requests = (await response.json()) as RecordedRequest[];
  return requests.filter((request) => request.path.startsWith(path));
}
