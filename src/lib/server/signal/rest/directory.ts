import { z } from 'zod';
import type { Person } from '../../../shared/messages.ts';
import { describeError, log } from '../../logger.ts';
import { hour, minute, second } from '../../security/durations.ts';
import {
  groupPrefix,
  hasName,
  unknownContact,
  unnamedGroup,
  type Contact,
  type ContactList
} from '../gateway.ts';
import { longTimeout, type ApiClient } from './api-client.ts';
import { SignalApiError } from '../signal-api-error.ts';
import type { Address } from './payload-schema.ts';
import { SlowSource } from './slow-source.ts';

const contactSchema = z.object({
  uuid: z.string(),
  number: z.string(),
  name: z.string(),
  username: z.string(),
  nickname: z.object({ name: z.string() }).partial().nullish(),
  // The service has a field "profile_name" too, but always leaves it empty.
  profile: z
    .object({ given_name: z.string(), lastname: z.string(), has_avatar: z.boolean() })
    .partial()
    .nullish(),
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

/** What is known about the contacts of one account. */
interface Sources {
  /** People in the user's contact list. */
  readonly contacts: SlowSource<ApiContact[]>;
  /** Everyone the account ever came across, such as members of groups, by address. */
  readonly everyone: SlowSource<ReadonlyMap<string, ApiContact>>;
  readonly groups: SlowSource<ApiGroup[]>;
  /** The names that were passed on already, by address. */
  readonly reported: Map<string, string>;
}

/** A message without the right name is better than one that arrives much later. */
const patienceForNames = 5 * second;
/** The browser asks again when the list is not complete yet. */
const patienceForContacts = 5 * second;

/** Longer, because only the photo itself has to wait for this. */
const patienceForPhotos = 20 * second;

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
  return nickname?.name || name || profileName || username || number || unknownContact;
}

function isAddressOf({ uuid, number }: ApiContact, address: string): boolean {
  return uuid.toLowerCase() === address || number === address;
}

function byAddress(contacts: readonly ApiContact[]): Map<string, ApiContact> {
  const people = new Map<string, ApiContact>();
  for (const contact of contacts) {
    for (const key of [contact.uuid.toLowerCase(), contact.number]) {
      if (key) people.set(key, contact);
    }
  }
  return people;
}

type NamesListener = (contacts: readonly Contact[]) => void;

/**
 * Knows the names of people and groups, which Signal mostly leaves out of messages.
 * signal-cli looks up the profile of every contact before it answers. With many contacts
 * that takes minutes the first time, so all of this happens in the background.
 */
export class Directory {
  readonly #api: ApiClient;
  readonly #sources = new Map<string, Sources>();
  readonly #listeners = new Map<string, NamesListener>();

  constructor(api: ApiClient) {
    this.#api = api;
  }

  /**
   * Starts loading, so everything is there by the time that it is needed. Names that
   * come too late for a message are passed on afterwards.
   */
  prepare(accountId: string, onNames: NamesListener): void {
    this.#listeners.set(accountId, onNames);
    void this.#loadAll(accountId);
  }

  /** For when names or groups have changed. */
  reload(accountId: string): void {
    const { contacts, everyone, groups } = this.#of(accountId);
    for (const source of [contacts, everyone, groups]) source.expire();
    void this.#loadAll(accountId);
  }

  forget(accountId: string): void {
    this.#sources.delete(accountId);
    this.#listeners.delete(accountId);
  }

  async person(accountId: string, address: Address, name?: string | null): Promise<Person> {
    const key = toAddress(address) ?? '';
    return { address: key, name: name || (await this.#findName(accountId, key)) };
  }

  async groupName(accountId: string, groupAddress: string): Promise<string> {
    const { groups } = this.#of(accountId);
    const find = () => groups.latest?.find(({ id }) => id === groupAddress);
    await this.#refresh(groups, find() ? hour : minute, patienceForNames);
    return find()?.name || unnamedGroup;
  }

  async groupAddresses(accountId: string): Promise<string[]> {
    const { groups } = this.#of(accountId);
    await this.#refresh(groups, hour, patienceForNames);
    return (groups.latest ?? []).map(({ id }) => id);
  }

  /** Everyone the user can write to, as far as known. */
  async contacts(accountId: string): Promise<ContactList> {
    const { contacts, groups } = this.#of(accountId);
    // The groups may fail: a list with only people is still useful.
    await Promise.all([
      contacts.refresh(minute, patienceForContacts),
      this.#refresh(groups, minute, patienceForContacts)
    ]);
    const people = (contacts.latest ?? []).flatMap((contact) => toContact(contact, accountId));
    const joined = (groups.latest ?? []).filter(
      ({ blocked, member }) => !blocked && member !== false
    );
    const self: Contact = { kind: 'direct', address: accountId, title: noteToSelf };
    return {
      contacts: [self, ...people, ...joined.map(toGroup)],
      isComplete: !contacts.isLoading && !groups.isLoading
    };
  }

  /**
   * Where the service keeps the photo of somebody. All accounts share that place, so this
   * gives nothing if the account itself does not know that there is a photo.
   */
  async photoPath(accountId: string, address: string): Promise<string[] | undefined> {
    const { contacts, everyone, groups } = this.#of(accountId);
    if (address.startsWith(groupPrefix)) {
      const isKnown = (await this.#require(groups)).some(({ id }) => id === address);
      return isKnown ? ['v1', 'groups', accountId, address, 'avatar'] : undefined;
    }
    const contact = (await this.#require(contacts)).find((one) => isAddressOf(one, address));
    const person = contact ?? (await this.#require(everyone)).get(address);
    return person?.profile?.has_avatar
      ? ['v1', 'contacts', accountId, address, 'avatar']
      : undefined;
  }

  /** For when there is no answer possible without it. */
  async #require<Value>(source: SlowSource<Value>): Promise<Value> {
    await this.#refresh(source, hour, patienceForPhotos);
    if (source.latest === undefined) throw new SignalApiError('unavailable');
    return source.latest;
  }

  async #loadAll(accountId: string): Promise<void> {
    const { contacts, everyone, groups } = this.#of(accountId);
    // In turn, because each of these can lead to many questions to Signal.
    for (const source of [contacts, groups, everyone]) {
      await this.#refresh(source, hour, longTimeout);
    }
  }

  async #findName(accountId: string, key: string): Promise<string> {
    if (key === accountId) return noteToSelf;
    const { contacts, everyone } = this.#of(accountId);
    await this.#refresh(contacts, hour, patienceForNames);
    const contact = contacts.latest?.find((one) => isAddressOf(one, key));
    if (contact) return nameOf(contact);
    await this.#refresh(everyone, everyone.latest?.has(key) ? hour : minute, patienceForNames);
    const person = everyone.latest?.get(key);
    if (person) return nameOf(person);
    return key.startsWith('+') ? key : unknownContact;
  }

  #of(accountId: string): Sources {
    const known = this.#sources.get(accountId);
    if (known) return known;
    const sources: Sources = {
      contacts: new SlowSource(() => this.#loadPeople(accountId, false)),
      everyone: new SlowSource(async () => byAddress(await this.#loadPeople(accountId, true))),
      groups: new SlowSource(() => this.#loadGroups(accountId)),
      reported: new Map()
    };
    this.#sources.set(accountId, sources);
    return sources;
  }

  async #loadPeople(accountId: string, isEveryone: boolean): Promise<ApiContact[]> {
    const people = await this.#fetchContacts(accountId, isEveryone);
    const contacts = people.flatMap((contact) => toContact(contact, accountId));
    this.#report(accountId, contacts);
    return people;
  }

  async #loadGroups(accountId: string): Promise<ApiGroup[]> {
    const groups = await this.#fetchGroups(accountId);
    this.#report(accountId, groups.map(toGroup));
    return groups;
  }

  /** Passes on only what is new, because every name leads to work for the database. */
  #report(accountId: string, contacts: readonly Contact[]): void {
    const { reported } = this.#of(accountId);
    const news = contacts.filter(
      (contact) => hasName(contact) && reported.get(contact.address) !== contact.title
    );
    for (const { address, title } of news) reported.set(address, title);
    if (news.length > 0) this.#listeners.get(accountId)?.(news);
  }

  /** Continues with what is known already when something goes wrong. */
  async #refresh(source: SlowSource<unknown>, maximumAge: number, patience: number) {
    try {
      await source.refresh(maximumAge, patience);
    } catch (error) {
      log('signal_unavailable', describeError(error));
    }
  }

  #fetchContacts(accountId: string, isEveryone: boolean): Promise<ApiContact[]> {
    const query = { all_recipients: String(isEveryone) };
    const path = ['v1', 'contacts', accountId];
    const request = { method: 'GET', path, query, timeout: longTimeout } as const;
    return this.#api.read(request, z.array(contactSchema));
  }

  #fetchGroups(accountId: string): Promise<ApiGroup[]> {
    const path = ['v1', 'groups', accountId];
    const request = { method: 'GET', path, timeout: longTimeout } as const;
    return this.#api.read(request, z.array(groupSchema));
  }
}

function toGroup({ id, name }: ApiGroup): Contact {
  return { kind: 'group', address: id, title: name || unnamedGroup };
}

function toContact(contact: ApiContact, accountId: string): Contact[] {
  const address = toAddress(contact);
  if (!address || address === accountId || contact.blocked) return [];
  return [{ kind: 'direct', address, title: nameOf(contact) }];
}
