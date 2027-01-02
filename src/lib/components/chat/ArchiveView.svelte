<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { archivedMessages, Conversation } from '#lib/client/messages/conversation.svelte.ts';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import { Selection } from '#lib/client/messages/selection.svelte.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import IconButton from './IconButton.svelte';
  import MessageActions from './MessageActions.svelte';
  import MessageFeed from './MessageFeed.svelte';
  import Pane from './Pane.svelte';
  import ReceiptsDialog from './ReceiptsDialog.svelte';
  import SelectionBar from './SelectionBar.svelte';

  interface Props {
    mailbox: Mailbox;
    /** The message to go to, such as a search result. */
    startFrom: Message | undefined;
    onback: () => void;
  }

  let { mailbox, startFrom, onback }: Props = $props();

  // Another starting point gets a new component, so these never have to change.
  const { conversation, start } = (() => ({
    conversation: new Conversation(mailbox, archivedMessages),
    start: startFrom
  }))();
  const selection = new Selection();
  const task = new Task();
  let feed: MessageFeed;
  let receipts: ReceiptsDialog;
  let messageActions = $state<MessageActions>();

  onMount(() => {
    void task.run(open);
    return mailbox.addListener(conversation);
  });

  async function open() {
    await conversation.startFrom(start);
    await tick();
    if (start) await feed.goTo(start.messageId, { highlights: true });
    else feed.focusCurrent();
  }

  async function finishSelecting() {
    selection.stop();
    await tick();
    feed.focusCurrent();
  }

  async function askDeletion(message: Message) {
    if (!selection.has(message.messageId)) selection.choose([message.messageId]);
    await tick();
    messageActions?.askDeletion();
  }
</script>

<Pane title="Archived messages" subtitle="From all chats" {onback}>
  {#snippet actions()}
    <IconButton
      icon="select"
      label="Select messages"
      aria-pressed={selection.isActive}
      onclick={() => (selection.isActive ? selection.stop() : selection.choose([]))}
    />
  {/snippet}
  <FailureMessage message={task.failure} />
  {#if conversation.isLoaded && conversation.messages.length === 0}
    <p class="muted">There are no archived messages.</p>
  {/if}
  <MessageFeed
    bind:this={feed}
    chatTitle={({ chatId }) => mailbox.find(chatId)?.title ?? ''}
    {conversation}
    {selection}
    {task}
    ondelete={askDeletion}
    onopenreceipts={(messageId) => receipts.open(messageId)}
  />
  {#if selection.isActive}
    <SelectionBar label="Selected messages" {selection} allIds={conversation.ids}>
      <MessageActions
        bind:this={messageActions}
        {mailbox}
        messages={conversation.messages.filter(({ messageId }) => selection.has(messageId))}
        isArchived
        ondone={finishSelecting}
      />
    </SelectionBar>
  {/if}
  <ReceiptsDialog bind:this={receipts} load={(messageId) => mailbox.loadReceipts(messageId)} />
</Pane>

<style>
  p {
    padding: 1rem;
  }
</style>
