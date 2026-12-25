/** What the rest of the app knows about Signal, whichever service is behind it. */
export interface SignalGateway {
  /** Starts receiving. Returns a function that stops it. */
  subscribe(number: string, onMessage: (message: IncomingMessage) => void): () => void;
  readAttachment(id: string): AsyncIterable<Uint8Array>;
  /** Removes the service's own, unencrypted copy. */
  deleteAttachment(id: string): Promise<void>;
}

export interface IncomingMessage {
  readonly chat: {
    readonly kind: 'direct' | 'group';
    readonly address: string;
    readonly title: string;
  };
  /** Undefined for messages that the user sent from another device. */
  readonly author: { readonly address: string; readonly name: string } | undefined;
  /** In milliseconds. Signal uses it, together with the author, to identify a message. */
  readonly sentAt: number;
  readonly text: string;
  readonly attachments: readonly IncomingAttachment[];
}

export interface IncomingAttachment {
  readonly id: string;
  readonly name: string;
  readonly contentType: string;
  readonly size: number;
}
