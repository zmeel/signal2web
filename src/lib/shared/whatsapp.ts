import type { AttachmentContent, StoredFile } from './messages.ts';

/** A chat from an export of WhatsApp. The server sees only its size. */
export interface SealedWhatsAppChat {
  readonly id: string;
  readonly sealed: string;
  /** All its files together, in bytes. */
  readonly size: number;
}

export interface WhatsAppChatUpdate {
  readonly sealed: string;
  /** An earlier export of the same chat, which this one takes the place of. */
  readonly replaces: string | null;
}

/** What is sealed. The messages are in a file of their own, and so is every picture. */
export interface WhatsAppChatDetails {
  readonly chatId: string;
  readonly title: string;
  /** The name of the user in this chat. Null if they wrote nothing. */
  readonly ownName: string | null;
  readonly people: readonly string[];
  readonly messages: number;
  readonly files: number;
  /** When the first and the last message were sent. */
  readonly from: number;
  readonly until: number;
  /** A compressed list of WhatsAppMessage. */
  readonly content: StoredFile;
}

export interface WhatsAppMessage {
  readonly sentAt: number;
  /** Absent for what WhatsApp itself reports, such as somebody joining a group. */
  readonly author?: string;
  readonly text: string;
  readonly attachment?: AttachmentContent;
  readonly isEdited?: true;
  /** Words of WhatsApp in place of the message, such as that a picture was left out. */
  readonly isRemark?: true;
}
