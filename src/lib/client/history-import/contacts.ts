import { callApi } from '../api.ts';
import type { Contact } from './overview.ts';

interface ContactList {
  readonly contacts: readonly Contact[];
  /** False while the server is still collecting them from Signal. */
  readonly isComplete: boolean;
}

const retryDelay = 3_000;
/** Without a complete list, the user can still tell which group is which. */
const maximumAttempts = 20;

/** Groups in an export are recognised by comparing them with the user's groups in Signal. */
export async function loadContacts(): Promise<readonly Contact[]> {
  const load = () => callApi<ContactList>('GET', '/api/signal/contacts');
  let list = await load();
  for (let attempt = 1; !list.isComplete && attempt < maximumAttempts; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, retryDelay));
    list = await load();
  }
  return list.contacts;
}
