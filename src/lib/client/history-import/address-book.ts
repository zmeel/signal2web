import type { Person } from '#lib/shared/messages.ts';
import { neutralise } from '../messages/safe-text.ts';
import type { ExportedAccount, ExportedBody, ExportedRecipient } from './export-format.ts';
import { toHex } from './signal-export.ts';

const unknownContact = 'Unknown contact';
/** Signal puts this character where somebody is mentioned. */
const mentionMark = '\uFFFC';

function toUuid(aci: string): string {
  return toHex(aci).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

function joined(...parts: (string | undefined)[]): string {
  return neutralise(parts.filter(Boolean).join(' ')).trim();
}

/** The same choice as for new messages: the user's own name for somebody comes first. */
function nameOf(contact: NonNullable<ExportedRecipient['contact']>): string {
  const { nickname, e164, username } = contact;
  return (
    joined(nickname?.given, nickname?.family) ||
    joined(contact.systemGivenName, contact.systemFamilyName) ||
    joined(contact.profileGivenName, contact.profileFamilyName) ||
    joined(username) ||
    (e164 ? `+${e164}` : unknownContact)
  );
}

/** Undefined for people without an address that Signal still uses. */
function toPerson({ contact }: ExportedRecipient): Person | undefined {
  if (!contact) return undefined;
  const { aci, e164 } = contact;
  if (aci) return { address: toUuid(aci), name: nameOf(contact) };
  return e164 ? { address: `+${e164}`, name: nameOf(contact) } : undefined;
}

/** Knows everyone in an export, where messages refer to people by number. */
export class AddressBook {
  readonly #people = new Map<string, Person>();
  readonly #names = new Map<string, string>();
  readonly #recipients = new Map<string, ExportedRecipient>();
  #ownName = 'You';
  #selfId = '';

  addAccount({ givenName, familyName }: ExportedAccount): void {
    this.#ownName = joined(givenName, familyName) || this.#ownName;
  }

  add(recipient: ExportedRecipient): void {
    this.#recipients.set(recipient.id, recipient);
    if (recipient.self) this.#selfId = recipient.id;
    const person = toPerson(recipient);
    if (!person) return;
    this.#people.set(recipient.id, person);
    this.#names.set(person.address, person.name);
  }

  recipient(id: string): ExportedRecipient | undefined {
    return this.#recipients.get(id);
  }

  isSelf(id: string): boolean {
    return id === this.#selfId;
  }

  person(id: string): Person | undefined {
    return this.#people.get(id);
  }

  /** Works from the end, so the earlier positions stay right. */
  fillMentions({ body, bodyRanges }: ExportedBody): string {
    let filled = body;
    for (const { start, length, mentionAci } of bodyRanges.toSorted((a, b) => b.start - a.start)) {
      if (!mentionAci || !filled.startsWith(mentionMark, start)) continue;
      // The export tells the ID of everyone except the user.
      const name = this.#names.get(toUuid(mentionAci)) ?? this.#ownName;
      filled = `${filled.slice(0, start)}@${name}${filled.slice(start + length)}`;
    }
    return filled;
  }
}
