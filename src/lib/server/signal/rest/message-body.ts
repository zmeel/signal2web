import type { MessageToSend } from '../gateway.ts';

type Attachment = MessageToSend['attachments'][number];

const plainType = 'application/octet-stream';

/** Encodes in groups of three bytes, so the parts can simply be put behind each other. */
async function* encodeBase64(source: AsyncIterable<Uint8Array>): AsyncGenerator<string> {
  let rest = Buffer.alloc(0);
  for await (const chunk of source) {
    const available = Buffer.concat([rest, chunk]);
    const usable = available.length - (available.length % 3);
    yield available.toString('base64', 0, usable);
    rest = available.subarray(usable);
  }
  yield rest.toString('base64');
}

/** The name in the notation of RFC 2231, which leaves no character with a special meaning. */
function encodeName(name: string): string {
  const safe = name.toWellFormed().replaceAll(/[/\\\0]/g, '_');
  const escape = (character: string) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`;
  return encodeURIComponent(safe).replaceAll(/[!'()*]/g, escape);
}

function describe({ name, contentType }: Attachment): string {
  const type = /^[\w.+-]+\/[\w.+-]+$/.test(contentType) ? contentType : plainType;
  return `data:${type};filename*=utf-8''${encodeName(name)};base64,`;
}

async function* writeBody(
  settings: object,
  attachments: readonly Attachment[]
): AsyncGenerator<Uint8Array> {
  const encoder = new TextEncoder();
  // Everything but the closing bracket, so the attachments can follow.
  yield encoder.encode(`${JSON.stringify(settings).slice(0, -1)},"base64_attachments":[`);
  for (const [index, attachment] of attachments.entries()) {
    yield encoder.encode(`${index > 0 ? ',' : ''}"${describe(attachment)}`);
    for await (const part of encodeBase64(attachment.content)) yield encoder.encode(part);
    yield encoder.encode('"');
  }
  yield encoder.encode(']}');
}

/** Writes the request bit by bit, so large files never have to fit in memory. */
export function createMessageBody(
  accountId: string,
  { chatAddress, text, quote, attachments }: MessageToSend
): AsyncIterable<Uint8Array> {
  const settings = {
    number: accountId,
    recipients: [chatAddress],
    message: text,
    text_mode: 'normal',
    // A note to self has to appear as sent by the user, not as received.
    notify_self: false,
    ...(quote && {
      quote_timestamp: quote.sentAt,
      quote_author: quote.author ?? accountId,
      quote_message: quote.text
    })
  };
  return writeBody(settings, attachments);
}
