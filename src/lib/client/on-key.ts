import type { Attachment } from 'svelte/attachments';
import { on } from 'svelte/events';

/**
 * Handles keys for a whole group of controls, such as arrow keys in a list. The group
 * itself is not a control, which is why this is not an ordinary event attribute.
 */
export function onKey(handle: (event: KeyboardEvent) => void): Attachment<HTMLElement> {
  return (group) => on(group, 'keydown', handle);
}
