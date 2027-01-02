import { getContext, setContext } from 'svelte';
import type { Photos } from '#lib/client/messages/photos.ts';

const key = Symbol('photos');

/** Makes photos available to every avatar inside the current component. */
export function providePhotos(photos: Photos): void {
  setContext(key, photos);
}

/** Gives nothing where people have no photos, as in chats from WhatsApp. */
export function usePhotos(): Photos | undefined {
  return getContext<Photos | undefined>(key);
}
