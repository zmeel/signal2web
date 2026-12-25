import { z } from 'zod';
import type { Person } from '../../../shared/messages.ts';
import { describeError, log } from '../../logger.ts';
import { hour, minute } from '../../security/durations.ts';
import { groupPrefix, type Contact } from '../gateway.ts';
import type { ApiClient } from './api-client.ts';
import type { Address } from './payload-schema.ts';

const contactSchema = z.object({
  uuid: z.string(),
  number: z.string(),
  name: z.string(),
  username: z.string(),
  nickname: z.object({ name: z.string() }).partial().nullish(),
  // The service has a field "profile_name" too, but always leaves it empty.
  profile: z.object({ given_name: z.string(), lastname: z.string() }).partial().nullish(),
  blocked: z.boolean()
});
type ApiContact = z.infer<typeof contactSchema>;

const groupSchema = z.object({
  id: z.string(),
  name: z.string(),
  blocked: z.boolean(),
  /** False after the user left the group. */
  member: z.boolean().optional()
});
type ApiGroup = z.infer<typeof groupSchema>;

interface Names {
  readonly loadedAt: number;
  readonly people: ReadonlyMap<string, string>;
  readonly groups: readonly ApiGroup[];
}

const unknown = 'Unknown contact';
const unnamed = 'Unnamed group';
export const noteToSelf = 'Note to Self';

/** The group ID as the service expects it: signal-cli's own ID, encoded once more. */
export function toGroupAddress(groupId: string): string {
  return `${groupPrefix}${Buffer.from(groupId).toString('base64')}`;
}

/** The stable identifier of a person; their number is only used if there is no other. */
export function toAddress({ uuid, number }: Address): string | undefined {
  return uuid?.toLowerCase() || number || undefined;
}

function nameOf(contact: ApiContact): string {
  const { nickname, name, profile, username, number } = contact;
  const profileName = [profile?.given_name, profile?.lastname].filter(Boolean).join(' ');
  return nickname?.name || name || profileName || username || number || unknown;
}

function namesByAddress(contacts: readonly ApiContact[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const contact of contacts) {
    for (const key of [contact.uuid.toLowerCase(), contact.number]) {
      if (key) names.set(key, nameOf(contact));
    }
  }
  return names;
}

/** Knows the names of people and groups, which Signal mostly leaves out of messages. */
export class Directory {
  readonly #api: ApiClient;
  readonly #names = new Map<string, Promise<Names>>();

  constructor(api: ApiClient) {
    this.#api = api;
  }

  forget(accountId: string): void {
    this.#names.delete(accountId);
  }

  async person(accountId: string, address: Address, name?: string | null): Promise<Person> {
    const key = toAddress(address) ?? '';
    return { address: key, name: name || (await this.#findName(accountId, key)) };
  }

  async groupName(accountId: string, groupAddress: string): Promise<string> {
    const { groups } = await this.#load(accountId, minute, (names) =>
      names.groups.some(({ id }) => id === groupAddress)
    );
    return groups.find(({ id }) => id === groupAddress)?.name || unnamed;
  }

  async groupAddresses(accountId: string): Promise<string[]> {
    const { groups } = await this.#load(accountId, hour);
    return groups.map(({ id }) => id);
  }

  /** Everyone the user can write to. Always up to date, because it is asked for rarely. */
  async contacts(accountId: string): Promise<Contact[]> {
    const [contacts, groups] = await Promise.all([
      this.#fetchContacts(accountId, false),
      this.#fetchGroups(accountId)
    ]);
    const people = contacts.flatMap((contact) => toContact(contact, accountId));
    const joined = groups.filter(({ blocked, member }) => !blocked && member !== false);
    return [
      { kind: 'direct', address: accountId, title: noteToSelf },
      ...people,
      ...joined.map(toGroup)
    ];
  }

  async #findName(accountId: string, key: string): Promise<string> {
    if (key === accountId) return noteToSelf;
    const { people } = await this.#load(accountId, minute, (names) => names.people.has(key));
    return people.get(key) ?? (key.startsWith('+') ? key : unknown);
  }

  /** Asks again after an hour, or sooner when what is needed was not there. */
  async #load(
    accountId: string,
    shortest: number,
    isEnough: (names: Names) => boolean = () => true
  ): Promise<Names> {
    const known = await this.#names.get(accountId);
    const age = Date.now() - (known?.loadedAt ?? 0);
    if (known && age < (isEnough(known) ? hour : shortest)) return known;
    const loading = this.#fetchNames(accountId);
    this.#names.set(accountId, loading);
    return loading;
  }

  /** A message without the right name is better than no message, so failures are not fatal. */
  async #fetchNames(accountId: string): Promise<Names> {
    try {
      const people = namesByAddress(await this.#fetchContacts(accountId, true));
      const groups = await this.#fetchGroups(accountId);
      return { loadedAt: Date.now(), people, groups };
    } catch (error) {
      log('signal_unavailable', describeError(error));
      return { loadedAt: Date.now(), people: new Map(), groups: [] };
    }
  }

  #fetchContacts(accountId: string, isEveryone: boolean): Promise<ApiContact[]> {
    const query = { all_recipients: String(isEveryone) };
    const path = ['v1', 'contacts', accountId];
    return this.#api.read({ method: 'GET', path, query }, z.array(contactSchema));
  }

  #fetchGroups(accountId: string): Promise<ApiGroup[]> {
    const path = ['v1', 'groups', accountId];
    return this.#api.read({ method: 'GET', path }, z.array(groupSchema));
  }
}

function toGroup({ id, name }: ApiGroup): Contact {
  return { kind: 'group', address: id, title: name || unnamed };
}

function toContact(contact: ApiContact, accountId: string): Contact[] {
  const address = toAddress(contact);
  if (!address || address === accountId || contact.blocked) return [];
  return [{ kind: 'direct', address, title: nameOf(contact) }];
}
