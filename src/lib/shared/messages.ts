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

export interface MessageContent {
  readonly chatId: string;
  readonly messageId: string;
  /** Absent for messages the user sent. */
  readonly authorName?: string;
  readonly text: string;
  readonly attachments: readonly AttachmentContent[];
}

export interface AttachmentContent {
  readonly name: string;
  /** Claimed by the sender, so never trusted for deciding how to display the file. */
  readonly contentType: string;
  readonly size: number;
  /** Absent when the file was not stored. */
  readonly stored?: { readonly id: string; readonly key: string };
  readonly missing?: 'too_large' | 'storage_full' | 'unavailable';
}

/** The readable parts are what the server needs for sorting and paging. */
export interface SealedChat {
  readonly id: string;
  readonly lastMessageAt: number;
  readonly sealed: string;
}

export interface SealedMessage {
  readonly id: string;
  readonly chatId: string;
  readonly sentAt: number;
  readonly sealed: string;
}

export interface MessagePage {
  readonly messages: readonly SealedMessage[];
  /** Pass this on to get the next, older page. */
  readonly older: string | null;
}

export interface LiveMessage {
  readonly chat: SealedChat;
  readonly message: SealedMessage;
}
