import type { CompletedMessage, MessageToImport } from '#lib/shared/history-import.ts';
import { neutralise } from '../messages/safe-text.ts';

/** The server accepts requests of up to 512 kB. This leaves room for the rest of it. */
const maximumContent = 400_000;
/** Longer than anything Signal lets people type, but not than what they can paste. */
const maximumTextLength = 50_000;

/** How full a request with these messages would be; more than 1 is too much. */
export function sizeOf(messages: readonly (MessageToImport | CompletedMessage)[]): number {
  const sizes = messages.map(({ sealed, files, ...rest }) => {
    const { edit, reactions } = 'edit' in rest ? rest : { edit: null, reactions: [] };
    const reactionSize = reactions.reduce((sum, reaction) => sum + reaction.sealed.length + 100, 0);
    return sealed.length + (edit?.sealed.length ?? 0) + reactionSize + files.length * 30 + 300;
  });
  return sizes.reduce((sum, size) => sum + size, 0) / maximumContent;
}

export function limitText(text: string, maximum = maximumTextLength): string {
  const safe = neutralise(text);
  return safe.length > maximum ? `${safe.slice(0, maximum).toWellFormed()}…` : safe;
}
