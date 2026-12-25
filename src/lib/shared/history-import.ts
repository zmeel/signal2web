import type { MessageReference } from './messages.ts';

/** Older messages come from an export that the browser reads and seals; see the README. */
export interface ChatToImport {
  readonly address: string;
  /** Chosen by the browser, because it is part of what gets sealed. */
  readonly id: string;
  readonly sealed: string;
  readonly isArchived: boolean;
}

/** Asks which messages are stored already. */
export interface MessageLookup {
  readonly address: string;
  readonly messages: readonly MessageReference[];
}

export interface MessageToImport extends MessageReference {
  readonly id: string;
  readonly sealed: string;
  readonly edit: ImportedEdit | null;
  readonly reactions: readonly { readonly author: string | null; readonly sealed: string }[];
  /** IDs of files that were uploaded before. */
  readonly files: readonly string[];
}

export interface ImportedEdit {
  readonly sealed: string;
  /** Signal can refer to the message by the time of any edit. */
  readonly editedAt: readonly number[];
}

export interface MessageImport {
  readonly address: string;
  readonly messages: readonly MessageToImport[];
}

/** How many messages one request can look up or store. */
export const maximumImportSize = 100;
/** In characters of the encoded text. */
export const maximumSealedSize = 400_000;
export const maximumEdits = 100;
export const maximumReactions = 300;
