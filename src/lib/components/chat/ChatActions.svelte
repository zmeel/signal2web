<script lang="ts">
  import { count } from '#lib/client/count.ts';
  import type { Chat } from '#lib/client/messages/open-sealed.ts';
  import { deleteHere, setArchived, setPinned } from '#lib/client/messages/organise.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import IconButton from './IconButton.svelte';

  interface Props {
    chats: readonly Chat[];
    /** For places without room for text. */
    isCompact?: boolean;
    ondone: () => void;
  }

  let { chats, isCompact = false, ondone }: Props = $props();

  const task = new Task();
  const ids = $derived(chats.map(({ chatId }) => chatId));
  const isArchived = $derived(chats.length > 0 && chats.every((chat) => chat.isArchived));
  const isPinned = $derived(chats.length > 0 && chats.every((chat) => chat.isPinned));
  const pinLabel = $derived(isPinned ? 'Unpin' : 'Pin');
  const archiveLabel = $derived(isArchived ? 'Restore' : 'Archive');
  const subject = $derived(chats.length === 1 ? 'this chat' : count(chats.length, 'chat'));

  async function archive() {
    if (await task.run(() => setArchived('chats', ids, !isArchived))) ondone();
  }

  async function pin() {
    const isDone = await task.run(() => setPinned(ids, !isPinned));
    // An open chat stays open, because it only moves in the list.
    if (isDone && !isCompact) ondone();
  }

  async function remove() {
    await deleteHere('chats', ids);
    ondone();
  }
</script>

{#if isCompact}
  {#if !isArchived}
    <IconButton
      icon={isPinned ? 'unpin' : 'pin'}
      label="{pinLabel} chat"
      disabled={task.isRunning}
      onclick={pin}
    />
  {/if}
  <IconButton
    icon={isArchived ? 'restore' : 'archive'}
    label="{archiveLabel} chat"
    disabled={task.isRunning}
    onclick={archive}
  />
{:else}
  {#if !isArchived}
    <button disabled={task.isRunning || ids.length === 0} onclick={pin}>{pinLabel}</button>
  {/if}
  <button disabled={task.isRunning || ids.length === 0} onclick={archive}>{archiveLabel}</button>
{/if}
<ConfirmButton
  label={isCompact ? 'Delete chat' : 'Delete'}
  {...isCompact ? { icon: 'delete' } : {}}
  disabled={ids.length === 0}
  question="Permanently delete {subject}?"
  consequence="All messages and attachments in {subject} are deleted from this server, also from the archive. This cannot be undone. Your phone and other people keep their own copies."
  onconfirm={remove}
/>
<FailureMessage message={task.failure} />
