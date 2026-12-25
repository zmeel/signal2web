import type { LiveUpdate } from '../../shared/messages.ts';
import type { AppContext } from '../app-context.ts';
import { findChats } from './chats.ts';
import { findMessage } from './messages.ts';

/** What happened, by ID. The current state is looked up when it is published. */
export interface Change {
  readonly chats?: readonly string[];
  readonly messages?: readonly string[];
  readonly removedChats?: readonly string[];
  readonly removedMessages?: readonly string[];
}

/** Shows a change on all open pages of the user. */
export function publish(
  { database, liveUpdates }: AppContext,
  userId: string,
  { chats = [], messages = [], removedChats = [], removedMessages = [] }: Change
): void {
  const update: LiveUpdate = {
    chats: findChats(database, userId, chats),
    messages: messages.flatMap((id) => findMessage(database, userId, id) ?? []),
    removedChats,
    removedMessages
  };
  liveUpdates.publish(userId, update);
}
