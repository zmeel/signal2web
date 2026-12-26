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

/** Asks for stored messages, to see whether files are missing. */
export interface StoredSelection {
  readonly address: string;
  readonly ids: readonly string[];
}

/** A stored message with files that were missing before. */
export interface CompletedMessage {
  readonly id: string;
  /** The beginning of the sealed content that this replaces, so that nothing newer is lost. */
  readonly replaces: string;
  readonly sealed: string;
  /** IDs of the added files, which were uploaded before. */
  readonly files: readonly string[];
}

export interface MessageCompletion {
  readonly address: string;
  readonly messages: readonly CompletedMessage[];
}

/** In characters. Sealed content starts with a random key, so this much is always different. */
export const replacedStart = 43;
/** How many messages one request can look up or store. */
export const maximumImportSize = 100;
/** In characters of the encoded text. */
export const maximumSealedSize = 400_000;
export const maximumEdits = 100;
export const maximumReactions = 300;
