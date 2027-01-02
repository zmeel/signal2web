<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import { formatDuration } from '#lib/client/dates.ts';
  import { Conversation, messagesOf } from '#lib/client/messages/conversation.svelte.ts';
  import { formerGroupPrefix } from '#lib/shared/messages.ts';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { confirmRead } from '#lib/client/messages/outgoing.ts';
  import { Selection } from '#lib/client/messages/selection.svelte.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import ChatActions from './ChatActions.svelte';
  import Composer from './Composer.svelte';
  import IconButton from './IconButton.svelte';
  import MessageActions from './MessageActions.svelte';
  import MessageFeed from './MessageFeed.svelte';
  import NewIdentityNotice from './NewIdentityNotice.svelte';
  import Pane from './Pane.svelte';
  import ReceiptsDialog from './ReceiptsDialog.svelte';
  import SelectionBar from './SelectionBar.svelte';

  interface Props {
    mailbox: Mailbox;
    chat: Chat;
    /** The message to go to, such as a search result. */
    startFrom: Message | undefined;
    onback: () => void;
    onopenshared: () => void;
  }

  let { mailbox, chat, startFrom, onback, onopenshared }: Props = $props();

  // Another chat gets a new component, so these never have to change.
  const { conversation, start } = (() => ({
    conversation: new Conversation(mailbox, messagesOf(chat.chatId)),
    start: startFrom
  }))();
  const task = new Task();
  const selection = new Selection();
  let feed: MessageFeed;
  let composer: Composer;
  let receipts: ReceiptsDialog;
  let messageActions = $state<MessageActions>();
  let replyTo = $state.raw<Message>();
  let visibility = $state<DocumentVisibilityState>('visible');
  let announcement = $state('');
  let announcedUntil = (() => chat.lastMessageAt)();
  /** Signal does not know this group any more, so nothing can be sent to it. */
  const isFormer = $derived(chat.address.startsWith(formerGroupPrefix));
  const details = $derived([
    ...(chat.kind === 'group' ? [isFormer ? 'Imported group' : 'Group'] : []),
    ...(chat.isArchived ? ['Archived'] : []),
    ...(chat.expiresIn ? [`Messages disappear after ${formatDuration(chat.expiresIn)}`] : [])
  ]);

  onMount(() => {
    void task.run(open);
    const stops = [mailbox.addListener(conversation), mailbox.addListener({ onMessage: announce })];
    return () => stops.forEach((stop) => stop());
  });

  /** Only for new messages, not for changes to earlier ones. */
  function announce({ chatId, author, text, sentAt }: Message) {
    if (chatId !== chat.chatId || !author || sentAt <= announcedUntil) return;
    announcedUntil = sentAt;
    announcement = `${author.name}: ${text}`;
  }

  async function open() {
    await conversation.startFrom(start);
    await tick();
    if (start) return feed.goTo(start.messageId, { highlights: true });
    focusComposer();
  }

  function focusComposer() {
    // On a phone this would open the on-screen keyboard over the messages.
    if (matchMedia('(hover: hover)').matches) composer.focus();
  }

  async function finishSelecting() {
    selection.stop();
    await tick();
    focusComposer();
  }

  async function askDeletion(message: Message) {
    if (!selection.has(message.messageId)) selection.choose([message.messageId]);
    await tick();
    messageActions?.askDeletion();
  }

  /** The newest messages are not on the screen yet when starting further back. */
  const showsNewest = $derived(conversation.isLoaded && !conversation.newer);
  const unreadUntil = $derived(showsNewest && chat.unread > 0 ? chat.lastMessageAt : undefined);

  $effect(() => {
    if (!unreadUntil || visibility !== 'visible') return;
    // Not important enough for an error message; the next visit tries again.
    untrack(() => confirmRead(chat, conversation.messages)).catch(() => undefined);
  });

  async function showSent() {
    await conversation.loadNewest();
    await tick();
    feed.scrollToNewest();
  }

  function reply(message: Message) {
    replyTo = message;
    composer.focus();
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    if (!isFormer) composer.addFiles(event.dataTransfer?.files ?? []);
  }
</script>

<svelte:document bind:visibilityState={visibility} />

<Pane
  title={chat.title}
  subtitle={details.join(' · ')}
  {chat}
  {onback}
  ondragover={(event) => event.preventDefault()}
  ondrop={drop}
>
  {#snippet actions()}
    <IconButton icon="media" label="Media, files and links" onclick={onopenshared} />
    <IconButton
      icon="select"
      label="Select messages"
      aria-pressed={selection.isActive}
      onclick={() => (selection.isActive ? selection.stop() : selection.choose([]))}
    />
    <span class="wide"><ChatActions chats={[chat]} isCompact ondone={onback} /></span>
  {/snippet}
  <FailureMessage message={task.failure} />
  {#if chat.hasNewIdentity}<NewIdentityNotice {chat} />{/if}
  <MessageFeed
    bind:this={feed}
    {chat}
    {conversation}
    {selection}
    {task}
    isReadOnly={isFormer}
    onreply={reply}
    ondelete={askDeletion}
    onopenreceipts={(messageId) => receipts.open(messageId)}
    onleave={() => composer.focus()}
  />
  <p class="visually-hidden" aria-live="polite">{announcement}</p>
  {#if selection.isActive}
    <SelectionBar label="Selected messages" {selection} allIds={conversation.ids}>
      <MessageActions
        bind:this={messageActions}
        {mailbox}
        messages={conversation.messages.filter(({ messageId }) => selection.has(messageId))}
        isArchived={false}
        ondone={finishSelecting}
      />
    </SelectionBar>
  {/if}
  {#if isFormer}
    <p class="former muted">You can only read this chat, because you are no longer in the group.</p>
  {/if}
  <!-- Only hidden, so an unfinished message with its files is kept. -->
  <div hidden={selection.isActive || isFormer}>
    <Composer
      bind:this={composer}
      {chat}
      drafts={mailbox.drafts}
      bind:replyTo
      onsent={showSent}
      onleave={() => feed.focusCurrent()}
    />
  </div>
  <ReceiptsDialog bind:this={receipts} load={(messageId) => mailbox.loadReceipts(messageId)} />
</Pane>

<style>
  .former {
    padding: 0.75rem 1rem;
    border-top: 1px solid var(--border);
    text-align: center;
  }

  .wide {
    display: flex;
    gap: 0.75rem;
  }

  /* On a phone, chats are archived and deleted from the list, where there is room. */
  @media (max-width: 48rem) {
    .wide {
      display: none;
    }
  }
</style>
