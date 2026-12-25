<script lang="ts">
  import { tick } from 'svelte';
  import { formatDay } from '#lib/client/dates.ts';
  import type { Conversation } from '#lib/client/messages/conversation.svelte.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { toggleReaction } from '#lib/client/messages/outgoing.ts';
  import { onKey } from '#lib/client/on-key.ts';
  import type { Task } from '#lib/client/task.svelte.ts';
  import MessageBubble from './MessageBubble.svelte';

  interface Props {
    chat: Chat;
    conversation: Conversation;
    /** For problems that happen here, shown by the parent. */
    task: Task;
    onreply: (message: Message) => void;
    /** Called when the keyboard user moves past the last message. */
    onleave: () => void;
  }

  let { chat, conversation, task, onreply, onleave }: Props = $props();

  let scroller: HTMLElement;
  let chosenId = $state<string>();
  let pickingId = $state<string>();
  let highlightedId = $state<string>();

  const messages = $derived(conversation.messages);
  const currentId = $derived(
    chosenId && conversation.find(chosenId) ? chosenId : messages.at(-1)?.messageId
  );

  function startsDay(index: number): boolean {
    const [previous, message] = [messages[index - 1], messages[index]];
    return !previous || formatDay(previous.sentAt) !== formatDay(message?.sentAt ?? 0);
  }

  function showsAuthor(index: number): boolean {
    const [previous, message] = [messages[index - 1], messages[index]];
    if (chat.kind !== 'group' || !message?.author) return false;
    return startsDay(index) || previous?.author?.address !== message.author.address;
  }

  /** Moves to a message, also from outside, such as after searching. */
  export async function goTo(messageId: string, { highlights = false } = {}): Promise<void> {
    chosenId = messageId;
    highlightedId = highlights ? messageId : undefined;
    await tick();
    const article = scroller.querySelector<HTMLElement>(`[data-id="${messageId}"]`);
    article?.focus({ preventScroll: true });
    article?.scrollIntoView({ block: highlights ? 'center' : 'nearest' });
  }

  export function focusCurrent(): void {
    if (currentId) void goTo(currentId);
  }

  export function scrollToNewest(): void {
    scroller.scrollTop = 0;
  }

  async function openQuoted(messageId: string) {
    if (await conversation.reach(messageId)) await goTo(messageId, { highlights: true });
  }

  /** Loads more as soon as the top comes into view. */
  function loadWhenVisible(button: HTMLElement) {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) void task.run(() => conversation.loadOlder());
    });
    observer.observe(button);
    return () => observer.disconnect();
  }

  function react(message: Message, emoji: string) {
    return task.run(() => toggleReaction(chat, message, emoji));
  }

  function closePicker(message: Message, isPicking: boolean) {
    pickingId = isPicking ? message.messageId : undefined;
    if (!isPicking) void goTo(message.messageId);
  }

  function move(index: number) {
    const message = messages[Math.max(0, index)];
    if (message) void goTo(message.messageId);
    else onleave();
  }

  function act(key: string, index: number): boolean {
    const message = messages[index];
    if (!message) return false;
    const actions: Record<string, () => void> = {
      ArrowUp: () => move(index - 1),
      ArrowDown: () => move(index + 1),
      Home: () => move(0),
      End: () => move(messages.length - 1),
      Escape: onleave,
      r: () => onreply(message),
      e: () => (pickingId = message.messageId)
    };
    actions[key]?.();
    return key in actions;
  }

  /** Only while a message itself has the focus, so buttons and links keep their own keys. */
  function handleKey(event: KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const { id } = (event.target as HTMLElement).dataset;
    const index = messages.findIndex(({ messageId }) => messageId === id);
    if (act(event.key, index)) event.preventDefault();
  }
</script>

<div class="scroller" data-testid="messages" bind:this={scroller}>
  <div class="content">
    {#if conversation.older}
      {#key conversation.older}
        <button
          class="older"
          disabled={task.isRunning}
          onclick={() => task.run(() => conversation.loadOlder())}
          {@attach loadWhenVisible}
        >
          Show older messages
        </button>
      {/key}
    {/if}
    <!-- "Feed" is the standard role for a list of articles that grows while reading. -->
    <div
      class="messages"
      role="feed"
      aria-label="Messages"
      aria-busy={task.isRunning}
      {@attach onKey(handleKey)}
    >
      {#each messages as message, index (message.messageId)}
        {#if startsDay(index)}<p class="day">{formatDay(message.sentAt)}</p>{/if}
        <article
          data-id={message.messageId}
          aria-label="{message.author?.name ?? 'You'}: {message.text}"
          onfocusin={() => (chosenId = message.messageId)}
          {@attach (article) => {
            article.tabIndex = message.messageId === currentId ? 0 : -1;
          }}
        >
          <MessageBubble
            {message}
            showsAuthor={showsAuthor(index)}
            isCurrent={message.messageId === currentId}
            isPicking={message.messageId === pickingId}
            isHighlighted={message.messageId === highlightedId}
            onreply={() => onreply(message)}
            onpick={(isPicking) => closePicker(message, isPicking)}
            onreact={(emoji) => react(message, emoji)}
            onopenquote={(id) => task.run(() => openQuoted(id))}
          />
        </article>
      {/each}
    </div>
  </div>
</div>

<style>
  /* Reversed, so the browser keeps the newest message in view, and keeps the reading
     position when older messages are added at the top. */
  .scroller {
    display: flex;
    flex: 1;
    flex-direction: column-reverse;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .content {
    margin-bottom: auto;
    padding: 1rem;
  }

  .messages {
    display: grid;
    gap: 0.5rem;
  }

  article {
    min-width: 0;
    border-radius: 0.9rem;
  }

  .day {
    justify-self: center;
    padding: 0.5rem;
    color: var(--text-muted);
    font-size: 0.8125rem;
  }

  .older {
    display: block;
    margin: 0 auto 0.5rem;
  }
</style>
