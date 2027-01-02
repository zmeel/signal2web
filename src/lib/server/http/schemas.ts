import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server';
import { z } from 'zod';
import {
  maximumEdits,
  maximumImportSize,
  maximumReactions,
  maximumSealedSize,
  replacedStart
} from '../../shared/history-import.ts';
import { confirmationCodeLength } from '../../shared/linking.ts';
import { isPushService } from '../notifications/push-services.ts';
import {
  maximumAttachments,
  maximumBulkSize,
  maximumReadMessages,
  maximumTextLength
} from '../../shared/messages.ts';

const base64Url = z
  .string()
  .regex(/^[\w-]*$/)
  .max(100_000);

function bytes(length: number): z.ZodType<Uint8Array> {
  return base64Url
    .transform((text) => new Uint8Array(Buffer.from(text, 'base64url')))
    .refine((value) => value.length === length);
}

const token = z.string().regex(/^[\w-]{43}$/);
/** A 24-byte nonce, the 32-byte private key and a 16-byte authentication tag. */
const keyWrap = bytes(72);

const label = z
  .string()
  .trim()
  .min(1)
  .max(40)
  // Control and invisible formatting characters could make two names look the same.
  .regex(/^[^\p{C}]+$/u)
  .transform((text) => text.normalize('NFC'));

/** NFKC turns look-alike variants, such as full-width letters, into ordinary ones. */
const userName = z
  .string()
  .transform((text) => text.normalize('NFKC'))
  .pipe(label);

export const inviteToken = z.object({ token });
export const inviteStart = z.object({ token, name: userName });
export const recoveryStart = z.object({ verifier: token });

export const recoveryKeys = z.object({ verifier: token, wrap: keyWrap });
export const passphraseKeys = z.object({ salt: bytes(16), wrap: keyWrap });

const id = z.string().regex(/^[\w-]{22}$/);
export const devicePin = z.object({ id, verifier: token, wrap: keyWrap });
export const pinAttempt = z.object({ verifier: token });

/**
 * Checks the parts of a WebAuthn response that matter to us; the library verifies
 * the content. Extension results are dropped, because they are the one place where
 * a browser could accidentally include the secret that unlocks a user's history.
 */
const credential = {
  id: base64Url,
  rawId: base64Url,
  type: z.literal('public-key')
};

const transport = z.enum(['ble', 'cable', 'hybrid', 'internal', 'nfc', 'smart-card', 'usb']);

const registration = z
  .object({
    ...credential,
    response: z.object({
      clientDataJSON: base64Url,
      attestationObject: base64Url,
      transports: z.array(transport).optional().catch(undefined)
    })
  })
  .transform((value) => ({ ...value, clientExtensionResults: {} }) as RegistrationResponseJSON);

const authentication = z
  .object({
    ...credential,
    response: z.object({
      clientDataJSON: base64Url,
      authenticatorData: base64Url,
      signature: base64Url,
      userHandle: base64Url.optional()
    })
  })
  .transform((value) => ({ ...value, clientExtensionResults: {} }) as AuthenticationResponseJSON);

const newPasskey = {
  registration,
  passkeyName: label,
  passkeyWrap: keyWrap.nullable()
};

const enrolment = z
  .object({
    ...newPasskey,
    publicKey: bytes(32),
    recovery: recoveryKeys,
    passphrase: passphraseKeys.nullable()
  })
  // Otherwise the recovery code would be the only way to read messages.
  .refine((keys) => keys.passkeyWrap !== null || keys.passphrase !== null);

export type Enrolment = z.infer<typeof enrolment>;

export const inviteCompletion = z.object({ token, name: userName, enrolment });
export const recoveryCompletion = z.object({ verifier: token, enrolment });
export const signIn = z.object({ authentication });
export const passkeyAddition = z.object(newPasskey);
export const newInvite = z.object({ isAdmin: z.boolean() });
export const userChange = z.object({ isDisabled: z.boolean() });

/** Written as "<time>.<message ID>", exactly as an earlier page returned it. */
export const pagePosition = z
  .string()
  .regex(/^\d{1,16}\.[\w-]{22}$/)
  .transform((text) => {
    const [sentAt = '', id = ''] = text.split('.');
    return { sentAt: Number(sentAt), id };
  })
  .optional();

const address = z.string().min(1).max(200);
const timestamp = z.number().int().positive();
const messageReference = { author: address.nullable(), sentAt: timestamp };
const messageText = z.string().max(maximumTextLength);

const outgoingAttachment = z.object({
  id,
  key: token,
  name: z.string().min(1).max(255),
  contentType: z.string().max(100),
  size: z.number().int().nonnegative()
});

export const outgoingMessage = z
  .object({
    address,
    text: messageText,
    quote: z
      .object({ ...messageReference, name: z.string().max(200), text: messageText })
      .nullable(),
    attachments: z.array(outgoingAttachment).max(maximumAttachments)
  })
  .refine(({ text, attachments }) => text.trim() !== '' || attachments.length > 0);

export const outgoingReaction = z.object({
  address,
  target: z.object(messageReference),
  // One emoji as Unicode defines it, so a reaction cannot smuggle in text.
  emoji: z.string().regex(/^\p{RGI_Emoji}$/v),
  isRemoved: z.boolean()
});

export const readMark = z.object({
  address,
  until: timestamp,
  messages: z.array(z.object({ author: address, sentAt: timestamp })).max(maximumReadMessages)
});
export const pushSubscription = z.object({
  endpoint: z.string().max(2000).refine(isPushService)
});
export const chatAddress = z.object({ address });
export const linkingConfirmation = z.object({
  code: z.string().regex(new RegExp(`^\\d{${confirmationCodeLength}}$`))
});

const ids = z.array(id).min(1).max(maximumBulkSize);
export const deletion = z.object({ ids });
export const archiving = z.object({ ids, isArchived: z.boolean() });
export const pinning = z.object({ ids, isPinned: z.boolean() });
export const remoteDeletion = z.object({ address, sentAt: timestamp });

/** Sealing adds 48 bytes, so anything shorter was not sealed. */
const sealed = z
  .string()
  .regex(/^[\w-]{65,}$/)
  .max(maximumSealedSize);
export const whatsAppChat = z.object({ sealed, replaces: id.nullable() });
export const chatToImport = z.object({ address, id, sealed, isArchived: z.boolean() });
export const messageLookup = z.object({
  address,
  messages: z.array(z.object(messageReference)).max(maximumImportSize)
});

const messageToImport = z.object({
  ...messageReference,
  id,
  sealed,
  edit: z.object({ sealed, editedAt: z.array(timestamp).max(maximumEdits) }).nullable(),
  reactions: z.array(z.object({ author: address.nullable(), sealed })).max(maximumReactions),
  files: z.array(id).max(maximumBulkSize)
});
export const storedSelection = z.object({
  address,
  ids: z.array(id).min(1).max(maximumImportSize)
});
const completedMessage = z.object({
  id,
  replaces: z.string().length(replacedStart),
  sealed,
  files: z.array(id).max(maximumBulkSize)
});
export const messageCompletion = z.object({
  address,
  messages: z.array(completedMessage).min(1).max(maximumImportSize)
});
export const messageImport = z.object({
  address,
  messages: z.array(messageToImport).min(1).max(maximumImportSize)
});
