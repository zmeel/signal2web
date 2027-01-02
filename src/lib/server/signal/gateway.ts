import type { ChatDetails, MessageNotice, Person, ReadMessage } from '../../shared/messages.ts';

/** What the rest of the app knows about Signal, whichever service is behind it. */
export interface SignalGateway {
  /** Starts receiving. Returns a function that stops it, once everything is passed on. */
  subscribe(accountId: string, onEvent: (event: IncomingEvent) => void): () => Promise<void>;
  /** Returns the time that Signal gave to the message, which is part of its identity. */
  send(accountId: string, message: MessageToSend): Promise<number>;
  react(accountId: string, reaction: ReactionToSend): Promise<void>;
  /** Works for messages of the user only. */
  deleteForEveryone(accountId: string, chatAddress: string, sentAt: number): Promise<void>;
  /** Tells the user's other devices, and the authors if the user allows that in Signal. */
  confirmRead(accountId: string, messages: readonly ReadMessage[]): Promise<void>;
  /** Everyone the user can write to. */
  listContacts(accountId: string): Promise<ContactList>;
  /** The photo that a contact or group has in Signal. Gives nothing for anyone unknown. */
  readPhoto(accountId: string, address: string): Promise<Uint8Array | undefined>;
  /** Accepts the new encryption key of a contact. */
  acceptIdentity(accountId: string, address: string): Promise<void>;
  readAttachment(id: string): AsyncIterable<Uint8Array>;
  /** Removes the service's own, unencrypted copy. */
  deleteAttachment(id: string): Promise<void>;
  /** Removes unencrypted files that nobody asked for. Meant to be called regularly. */
  deleteLeftovers(): Promise<void>;
}

/** Manages for which Signal accounts the service is a linked device. */
export interface SignalDevices {
  /** Returns the content of a QR code. Whoever scans it links their account. */
  startLinking(): Promise<string>;
  listAccounts(): Promise<string[]>;
  /** Removes the device keys and contacts of an account from the service. */
  removeAccount(accountId: string): Promise<void>;
}

export type IncomingEvent =
  | { readonly type: 'message'; readonly message: IncomingMessage }
  | { readonly type: 'edit'; readonly edit: IncomingEdit }
  | { readonly type: 'reaction'; readonly reaction: IncomingReaction }
  | { readonly type: 'deletion'; readonly deletion: IncomingDeletion }
  | { readonly type: 'timer'; readonly timer: IncomingTimer }
  | { readonly type: 'read'; readonly read: ReadElsewhere }
  | { readonly type: 'receipt'; readonly receipt: IncomingReceipt }
  | { readonly type: 'identity'; readonly person: Person }
  /** Names that became known, or changed. */
  | { readonly type: 'names'; readonly contacts: readonly Contact[] };

/** The addresses of groups start with this, and those of people never do. */
export const groupPrefix = 'group.';

/** A person or group, whether or not there is a chat with them here. */
export type Contact = Omit<ChatDetails, 'chatId'>;

/** Names for people and groups as long as Signal has not told the real one. */
export const unknownContact = 'Unknown contact';
export const unnamedGroup = 'Unnamed group';

export function hasName({ title, address }: Contact): boolean {
  return ![unknownContact, unnamedGroup, address].includes(title);
}

export interface ContactList {
  readonly contacts: readonly Contact[];
  /** False while Signal is still collecting them, which can take minutes. */
  readonly isComplete: boolean;
}

export interface IncomingMessage {
  readonly chat: Contact;
  /** Undefined for messages that the user sent from another device. */
  readonly author: Person | undefined;
  /** In milliseconds. Signal uses it, together with the author, to identify a message. */
  readonly sentAt: number;
  readonly text: string;
  readonly quote?: {
    readonly author: Person | undefined;
    readonly sentAt: number;
    readonly text: string;
  };
  readonly attachments: readonly IncomingAttachment[];
  /** Says what the message is when this app cannot show it. */
  readonly notice?: MessageNotice | undefined;
  /** In seconds, for a message that disappears. */
  readonly expiresIn?: number | undefined;
}

/** The author replaced the text of a message. */
export interface IncomingEdit {
  readonly chatAddress: string;
  readonly target: MessageTarget;
  /** From now on, Signal can use this time too when it refers to the message. */
  readonly editedAt: number;
  readonly text: string;
}

/** The user read a message on another device. */
export interface ReadElsewhere extends ReadMessage {
  /** Signal does not tell in which chat, so these are the possible ones. */
  readonly chatAddresses: readonly string[];
}

/** Somebody received or read messages of the user. */
export interface IncomingReceipt {
  readonly person: Person;
  readonly isRead: boolean;
  /** When that happened, in milliseconds. */
  readonly at: number;
  /** Signal identifies the messages by these times only. */
  readonly sentAts: readonly number[];
  /** Nor does it tell in which chats they are, so these are the possible ones. */
  readonly chatAddresses: readonly string[];
}

/** Somebody deleted their own message for everyone. */
export interface IncomingDeletion {
  readonly chatAddress: string;
  readonly author: Person | undefined;
  readonly sentAt: number;
}

/** The timer for disappearing messages of a chat was changed, or switched off. */
export interface IncomingTimer {
  readonly chatAddress: string;
  readonly expiresIn: number | undefined;
}

export interface IncomingAttachment {
  readonly id: string;
  readonly name: string;
  readonly contentType: string;
  readonly size: number;
}

/** The author is the address of a contact, or undefined for the user. */
export interface MessageTarget {
  readonly author: string | undefined;
  readonly sentAt: number;
}

export interface IncomingReaction {
  readonly chatAddress: string;
  readonly author: Person | undefined;
  readonly target: MessageTarget;
  readonly emoji: string;
  readonly isRemoved: boolean;
}

export type ReactionToSend = Omit<IncomingReaction, 'author'>;

export interface MessageToSend {
  readonly chatAddress: string;
  readonly text: string;
  readonly quote: (MessageTarget & { readonly text: string }) | undefined;
  readonly attachments: readonly {
    readonly name: string;
    readonly contentType: string;
    readonly content: AsyncIterable<Uint8Array>;
  }[];
}
