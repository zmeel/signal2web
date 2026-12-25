import type { Person } from '../../shared/messages.ts';

/** What the rest of the app knows about Signal, whichever service is behind it. */
export interface SignalGateway {
  /** Starts receiving. Returns a function that stops it. */
  subscribe(number: string, onEvent: (event: IncomingEvent) => void): () => void;
  /** Returns the time that Signal gave to the message, which is part of its identity. */
  send(number: string, message: MessageToSend): Promise<number>;
  react(number: string, reaction: ReactionToSend): Promise<void>;
  /** Works for messages of the user only. */
  deleteForEveryone(number: string, chatAddress: string, sentAt: number): Promise<void>;
  readAttachment(id: string): AsyncIterable<Uint8Array>;
  /** Removes the service's own, unencrypted copy. */
  deleteAttachment(id: string): Promise<void>;
}

export type IncomingEvent =
  | { readonly type: 'message'; readonly message: IncomingMessage }
  | { readonly type: 'reaction'; readonly reaction: IncomingReaction }
  | { readonly type: 'deletion'; readonly deletion: IncomingDeletion }
  | { readonly type: 'timer'; readonly timer: IncomingTimer };

export interface IncomingMessage {
  readonly chat: {
    readonly kind: 'direct' | 'group';
    readonly address: string;
    readonly title: string;
  };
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
  /** In seconds, for a message that disappears. */
  readonly expiresIn?: number | undefined;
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
