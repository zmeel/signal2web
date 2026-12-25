<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { callApi } from '#lib/client/api.ts';
  import { Conversation } from '#lib/client/messages/conversation.svelte.ts';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import Avatar from './Avatar.svelte';
  import Composer from './Composer.svelte';
  import IconButton from './IconButton.svelte';
  import MessageFeed from './MessageFeed.svelte';

  interface Props {
    mailbox: Mailbox;
    chat: Chat;
    /** Set when coming from a search result: that message last, newer ones before it. */
    startFrom: readonly Message[];
    onback: () => void;
  }

  let { mailbox, chat, startFrom, onback }: Props = $props();

  // Another chat gets a new component, so these never have to change.
  const { conversation, start } = (() => ({
    conversation: new Conversation(mailbox, chat.chatId),
    start: startFrom
  }))();
  const task = new Task();
  let feed: MessageFeed;
  let composer: Composer;
  let replyTo = $state.raw<Message>();
  let visibility = $state<DocumentVisibilityState>('visible');
  let announcement = $state('');

  onMount(() => {
    void task.run(open);
    const announce = ({ chatId, author, text }: Message) => {
      if (chatId === chat.chatId && author) announcement = `${author.name}: ${text}`;
    };
    const stops = [
      mailbox.addListener(conversation),
      mailbox.addListener({ onMessage: announce, onReconnect: async () => {} })
    ];
    return () => stops.forEach((stop) => stop());
  });

  async function open() {
    await conversation.startFrom(start);
    await tick();
    const target = start.at(-1);
    if (target) return feed.goTo(target.messageId, { highlights: true });
    // On a phone this would open the on-screen keyboard over the messages.
    if (matchMedia('(hover: hover)').matches) composer.focus();
  }

  const unreadUntil = $derived(chat.unread > 0 ? chat.lastMessageAt : 0);

  $effect(() => {
    if (!unreadUntil || visibility !== 'visible') return;
    const until = unreadUntil;
    // Not important enough for an error message; the next visit tries again.
    callApi('POST', `/api/chats/${chat.chatId}/read`, { until }).catch(() => undefined);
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
    composer.addFiles(event.dataTransfer?.files ?? []);
  }
</script>

<svelte:document bind:visibilityState={visibility} />

<section aria-labelledby="chat-title" ondragover={(event) => event.preventDefault()} ondrop={drop}>
  <header>
    <span class="back"><IconButton icon="back" label="Back to chats" onclick={onback} /></span>
    <Avatar name={chat.title} address={chat.address} />
    <div>
      <!-- On a phone, this is the only part of the page that is visible. -->
      <h1 id="chat-title"><bdi>{chat.title}</bdi></h1>
      {#if chat.kind === 'group'}<p class="muted">Group</p>{/if}
    </div>
  </header>
  <FailureMessage message={task.failure} />
  <MessageFeed
    bind:this={feed}
    {chat}
    {conversation}
    {task}
    onreply={reply}
    onleave={() => composer.focus()}
  />
  <p class="visually-hidden" aria-live="polite">{announcement}</p>
  <Composer
    bind:this={composer}
    {chat}
    drafts={mailbox.drafts}
    bind:replyTo
    onsent={showSent}
    onleave={() => feed.focusCurrent()}
  />
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  header {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    padding: 0.5rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--raised);
  }

  header div {
    min-width: 0;
  }

  h1 {
    overflow: hidden;
    font-size: 1.125rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .back {
    display: none;
  }

  @media (max-width: 48rem) {
    .back {
      display: block;
    }

    header {
      padding-inline: 0.25rem;
    }
  }
</style>
