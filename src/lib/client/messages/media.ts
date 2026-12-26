import type { AttachmentContent } from '#lib/shared/messages.ts';

export interface MediaType {
  readonly kind: 'image' | 'audio' | 'video';
  readonly type: string;
}

const image = (type: string): MediaType => ({ kind: 'image', type: `image/${type}` });
const audio = (type: string): MediaType => ({ kind: 'audio', type: `audio/${type}` });
const video = (type: string): MediaType => ({ kind: 'video', type: `video/${type}` });

/** The first bytes of each supported format, as hexadecimal digits. */
const signatures: readonly [RegExp, MediaType][] = [
  [/^89504e470d0a1a0a/, image('png')],
  [/^ffd8ff/, image('jpeg')],
  [/^474946383[79]61/, image('gif')],
  // "RIFF", a size, and then the actual format: "WEBP" or "WAVE".
  [/^52494646.{8}57454250/, image('webp')],
  [/^52494646.{8}57415645/, audio('wav')],
  // A size, "ftyp", and then the variant: "avif", "M4A " or one of the video types.
  [/^.{8}6674797061766966/, image('avif')],
  [/^.{8}667479704d344120/, audio('mp4')],
  [/^.{8}66747970(69736f|6d7034|61766331|4d3456|7174)/, video('mp4')],
  [/^4f676753/, audio('ogg')],
  [/^(494433|fffb|fff3|fff2)/, audio('mpeg')],
  [/^(fff1|fff9)/, audio('aac')],
  [/^1a45dfa3/, video('webm')]
];

/**
 * Recognises media by content, because the type that a sender claims can be a lie.
 * Formats that can contain scripts, such as SVG, are left out on purpose.
 */
export function detectMedia(start: Uint8Array): MediaType | undefined {
  const bytes = [...start.subarray(0, 16)].map((byte) => byte.toString(16).padStart(2, '0'));
  return signatures.find(([pattern]) => pattern.test(bytes.join('')))?.[1];
}

/** Whether it is worth fetching a file to show it. The content decides afterwards. */
export function claimsToBeMedia(contentType: string): boolean {
  return /^(image|audio|video)\//.test(contentType) && !contentType.includes('svg');
}

/** Larger pictures are only fetched on request, to save data and memory. */
const automaticLimit = 10 * 1024 * 1024;

export function isSmallPicture({ contentType, size }: AttachmentContent): boolean {
  return claimsToBeMedia(contentType) && contentType.startsWith('image/') && size <= automaticLimit;
}
