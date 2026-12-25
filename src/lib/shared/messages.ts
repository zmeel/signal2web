/**
 * What the server seals for a user and the browser opens again. IDs are repeated
 * inside, so the browser notices if stored records were swapped around.
 */
export interface ChatDetails {
  readonly chatId: string;
  readonly kind: 'direct' | 'group';
  readonly title: string;
  /** How Signal identifies the contact or group. */
  readonly address: string;
}

export interface Person {
  readonly address: string;
  readonly name: string;
}

export interface MessageContent {
  readonly chatId: string;
  readonly messageId: string;
  /** Absent for messages the user sent. */
  readonly author?: Person;
  readonly text: string;
  readonly quote?: Quote;
  readonly attachments: readonly AttachmentContent[];
}

/** The message that this one replies to. */
export interface Quote {
  /** Absent when the user wrote the quoted message. */
  readonly author?: Person;
  readonly text: string;
  readonly sentAt: number;
  /** Absent when the original is not stored here. */
  readonly messageId?: string;
}

export interface ReactionContent {
  readonly messageId: string;
  /** Absent for reactions of the user. */
  readonly author?: Person;
  readonly emoji: string;
}

export interface AttachmentContent {
  readonly name: string;
  /** Claimed by the sender, so never trusted for deciding how to display the file. */
  readonly contentType: string;
  readonly size: number;
  /** Absent when the file was not stored. */
  readonly stored?: StoredFile;
  readonly missing?: 'too_large' | 'storage_full' | 'unavailable';
}

export interface StoredFile {
  readonly id: string;
  readonly key: string;
}

/** The readable parts are what the server needs for sorting, paging and counting. */
export interface SealedChat {
  readonly id: string;
  readonly lastMessageAt: number;
  readonly unread: number;
  readonly sealed: string;
  readonly latest: SealedMessage | null;
}

export interface SealedMessage {
  readonly id: string;
  readonly chatId: string;
  readonly sentAt: number;
  readonly sealed: string;
  /** Each one is a sealed ReactionContent. */
  readonly reactions: readonly string[];
}

export interface MessagePage {
  readonly messages: readonly SealedMessage[];
  /** Pass this on to get the next, older page. */
  readonly older: string | null;
}

/** Sent to open pages when a chat changes, with the message that is new or changed. */
export interface LiveUpdate {
  readonly chat: SealedChat;
  readonly message?: SealedMessage;
}

/**
 * Points at a message the way Signal does: by its author and time. The server stores
 * neither in readable form, so the browser supplies them and the server checks them.
 */
export interface MessageReference {
  /** Null when the user wrote the message. */
  readonly author: string | null;
  readonly sentAt: number;
}

export interface OutgoingMessage {
  /** Of the chat; checked by the server for the same reason. */
  readonly address: string;
  readonly text: string;
  readonly quote: (MessageReference & { readonly name: string; readonly text: string }) | null;
  readonly attachments: readonly OutgoingAttachment[];
}

export interface OutgoingAttachment extends StoredFile {
  readonly name: string;
  readonly contentType: string;
  readonly size: number;
}

export interface OutgoingReaction {
  readonly address: string;
  readonly target: MessageReference;
  readonly emoji: string;
  readonly isRemoved: boolean;
}

export const maximumTextLength = 10_000;
export const maximumAttachments = 10;
