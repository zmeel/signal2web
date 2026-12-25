import { z } from 'zod';

/**
 * The parts of Signal's export that this app uses. Signal's apps on phones and computers
 * all write the same format. It leaves out everything that has its default value.
 */

// Otherwise zod tries to build code at run time, which the security policy forbids.
z.config({ jitless: true });

/** Large numbers are written as text. */
const id = z.union([z.string(), z.number()]).transform(String).default('0');
const time = z.coerce.number().int().nonnegative().default(0);
const text = z.string().default('');

const fullName = z.object({ given: text, family: text });
const contact = z.object({
  /** Signal's permanent ID of a person, as 16 encoded bytes. */
  aci: z.string().optional(),
  e164: z.union([z.string(), z.number()]).transform(String).optional(),
  username: text,
  nickname: fullName.optional(),
  systemGivenName: text,
  systemFamilyName: text,
  profileGivenName: text,
  profileFamilyName: text
});
const group = z.object({
  snapshot: z.object({ title: z.object({ title: text }).optional() }).optional()
});
const recipient = z.object({
  id,
  self: z.object({}).optional(),
  contact: contact.optional(),
  group: group.optional()
});

const chat = z.object({ id, recipientId: id, archived: z.boolean().default(false) });

const bodyRange = z.object({
  start: z.number().default(0),
  length: z.number().default(0),
  mentionAci: z.string().optional()
});
const body = z.object({ body: text, bodyRanges: z.array(bodyRange).default([]) });

const file = z.object({
  contentType: z.string().default('application/octet-stream'),
  fileName: z.string().optional(),
  locatorInfo: z
    .object({ size: z.number().default(0), plaintextHash: z.string().optional() })
    .optional()
});
const attachment = z.object({ pointer: file.optional(), flag: z.string().optional() });

const quote = z.object({
  targetSentTimestamp: time,
  authorId: id,
  text: body.optional(),
  attachments: z
    .array(z.object({ contentType: z.string().optional(), fileName: z.string().optional() }))
    .default([])
});
const reactions = z.array(z.object({ emoji: text, authorId: id })).default([]);

const standardMessage = z.object({
  text: body.optional(),
  longText: file.optional(),
  quote: quote.optional(),
  attachments: z.array(attachment).default([]),
  reactions
});
const storyReply = z.object({
  textReply: z.object({ text: body.optional() }).optional(),
  emoji: text,
  reactions
});
const withReactions = z.object({ reactions }).optional();
const present = z.object({}).optional();

const version = z.object({ dateSent: time, standardMessage: standardMessage.optional() });
const chatItem = version.extend({
  chatId: id,
  authorId: id,
  expiresInMs: time,
  /** Earlier versions of an edited message. */
  revisions: z.array(version).default([]),
  directStoryReplyMessage: storyReply.optional(),
  poll: z.object({ question: text, reactions }).optional(),
  contactMessage: withReactions,
  stickerMessage: withReactions,
  viewOnceMessage: withReactions,
  paymentNotification: present,
  remoteDeletedMessage: present,
  adminDeletedMessage: present
});

export const frame = z.object({
  account: z.object({ givenName: text, familyName: text }).optional(),
  recipient: recipient.optional(),
  chat: chat.optional(),
  chatItem: chatItem.optional()
});

export const metadata = z.object({ version: z.number() });

export type Frame = z.infer<typeof frame>;
export type ExportedAccount = NonNullable<Frame['account']>;
export type ExportedRecipient = z.infer<typeof recipient>;
export type ExportedChat = z.infer<typeof chat>;
export type ExportedItem = z.infer<typeof chatItem>;
export type ExportedBody = z.infer<typeof body>;
export type ExportedFile = z.infer<typeof file>;
export type ExportedAttachment = z.infer<typeof attachment>;
export type ExportedQuote = z.infer<typeof quote>;
