import { z } from 'zod';

/**
 * The parts of signal-cli's messages that this app uses. Fields can be missing or null;
 * what is unknown or malformed must never stop the messages behind it.
 */
const text = z.string().nullish();
const flag = z.boolean().nullish();
const time = z.number().int().positive();

export interface Address {
  readonly uuid?: string | null | undefined;
  readonly number?: string | null | undefined;
}

const mention = z.object({
  uuid: text,
  number: text,
  start: z.number().int().nonnegative(),
  length: z.number().int().nonnegative()
});

const attachment = z.object({
  id: text,
  contentType: text,
  filename: text,
  size: z.number().nullish(),
  isVoiceNote: flag
});

const quote = z.object({
  id: time,
  authorUuid: text,
  authorNumber: text,
  text,
  mentions: z.array(mention).nullish(),
  attachments: z.array(z.object({ filename: text, contentType: text })).nullish()
});

const reaction = z.object({
  emoji: z.string(),
  targetAuthorUuid: text,
  targetAuthorNumber: text,
  targetSentTimestamp: time,
  isRemove: flag
});

const adminDelete = z.object({
  targetAuthorUuid: text,
  targetAuthorNumber: text,
  targetTimestamp: time
});

const content = z.object({
  timestamp: time,
  message: text,
  expiresInSeconds: z.number().int().nonnegative().nullish(),
  isExpirationUpdate: flag,
  viewOnce: flag,
  mentions: z.array(mention).nullish(),
  attachments: z.array(attachment).nullish(),
  quote: quote.nullish(),
  reaction: reaction.nullish(),
  remoteDelete: z.object({ targetTimestamp: time }).nullish(),
  adminDelete: adminDelete.nullish(),
  sticker: z.object({}).nullish(),
  pollCreate: z.object({ question: z.string() }).nullish(),
  payment: z.object({}).nullish(),
  contacts: z.array(z.object({})).nullish(),
  groupInfo: z.object({ groupId: z.string(), groupName: text }).nullish()
});

const edit = z.object({ targetSentTimestamp: time, dataMessage: content });

/** Sent by the user from another device. For an edit, the content is inside that edit. */
const sentMessage = content.partial({ timestamp: true }).extend({
  destinationUuid: text,
  destinationNumber: text,
  editMessage: edit.nullish()
});

const readMessage = z.object({ senderUuid: text, senderNumber: text, timestamp: time });

const receiptMessage = z.object({
  when: time,
  isDelivery: flag,
  isRead: flag,
  /** For a voice message or a picture that can be seen once: it was played or opened. */
  isViewed: flag,
  timestamps: z.array(time)
});

const envelope = z.object({
  sourceUuid: text,
  sourceNumber: text,
  sourceName: text,
  dataMessage: content.nullish(),
  editMessage: edit.nullish(),
  receiptMessage: receiptMessage.nullish(),
  syncMessage: z
    .object({
      sentMessage: sentMessage.nullish(),
      readMessages: z.array(readMessage).nullish(),
      type: text
    })
    .nullish()
});

export const payloadSchema = z.object({
  account: z.string(),
  envelope: envelope.nullish(),
  exception: z.object({ type: text }).nullish()
});

export type Payload = z.infer<typeof payloadSchema>;
export type Content = z.infer<typeof content>;
export type Edit = z.infer<typeof edit>;
export type SentMessage = z.infer<typeof sentMessage>;
export type ReceiptMessage = z.infer<typeof receiptMessage>;
export type Mention = z.infer<typeof mention>;
export type SignalAttachment = z.infer<typeof attachment>;
