/** Characters that reverse or reorder text, which can make "gpj.exe" look like "exe.jpg". */
const directionOverrides = /[\u202a-\u202e\u2066-\u2069]/g;
/** Invisible control characters, except tab and line break. */
const controls = /(?![\t\n])\p{Cc}/gu;

/** For every text that somebody else could have written. */
export function neutralise(text: string): string {
  return text.replace(directionOverrides, '').replace(controls, '');
}

export interface TextPart {
  readonly text: string;
  readonly link?: string;
}

/** Leaves out punctuation at the end, which usually belongs to the sentence. */
const webAddress = /https?:\/\/[^\s<>"]*[^\s<>"'.,;:!?)\]}]/giu;

/**
 * Returns an address only if it leads where it seems to. The host is compared after
 * the browser has parsed it, which exposes look-alike letters and hidden user names.
 */
function toLink(text: string): string | undefined {
  if (!URL.canParse(text)) return undefined;
  const { href, host, username } = new URL(text);
  const shown = text.split('/')[2]?.toLowerCase();
  return !username && shown === host ? href : undefined;
}

export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let position = 0;
  for (const { 0: match, index } of text.matchAll(webAddress)) {
    const link = toLink(match);
    if (!link) continue;
    if (index > position) parts.push({ text: text.slice(position, index) });
    parts.push({ text: match, link });
    position = index + match.length;
  }
  if (position < text.length) parts.push({ text: text.slice(position) });
  return parts;
}
