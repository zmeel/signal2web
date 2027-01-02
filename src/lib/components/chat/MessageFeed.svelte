<script lang="ts">
  import { tick } from 'svelte';
  import { on } from 'svelte/events';
  import { formatDay } from '#lib/client/dates.ts';
  import type { MessageList } from '#lib/client/messages/conversation.svelte.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { previewText, toggleReaction } from '#lib/client/messages/outgoing.ts';
  import type { Selection } from '#lib/client/messages/selection.svelte.ts';
  import { onKey } from '#lib/client/on-key.ts';
  import type { Task } from '#lib/client/task.svelte.ts';
  import MessageBubble from './MessageBubble.svelte';

  interface Props {
    /** Absent in the archive, where messages of all chats are together. */
    chat?: Chat;
    /** Shown with every message, for the archive. */
    chatTitle?: (message: Message) => string;
    conversation: MessageList;
    /** Absent where nothing can be done with messages. */
    selection?: Selection;
    /** Whether replies and reactions are impossible. */
    isReadOnly?: boolean;
    /** For problems that happen here, shown by the parent. */
    task: Task;
    onreply?: (message: Message) => void;
    ondelete?: (message: Message) => void;
    /** Shows who received and read a message. Absent where that is not possible. */
    onopenreceipts?: (messageId: string) => void;
    /** Called when the keyboard user moves past the last message. */
    onleave?: () => void;
  }

  let {
    chat,
    chatTitle,
    conversation,
    selection,
    isReadOnly = false,
    task,
    onreply,
    ondelete,
    onopenreceipts,
    onleave
  }: Props = $props();

  let scroller: HTMLElement;
  let content: HTMLElement;
  let chosenId = $state<string>();
  let openedId = $state<string>();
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

  function isDeleted(messageId: string | undefined): boolean {
    return messageId !== undefined && conversation.find(messageId)?.isDeleted === true;
  }

  /** Such messages are close together. The archive names the chat of each one instead. */
  function followsOwnAuthor(index: number): boolean {
    const [previous, message] = [messages[index - 1], messages[index]];
    if (!chat || startsDay(index) || previous?.remark === 'chat') return false;
    return previous?.author?.address === message?.author?.address;
  }

  function labelOf(message: Message): string {
    const text = previewText(message);
    return message.remark === 'chat' ? text : `${message.author?.name ?? 'You'}: ${text}`;
  }

  function showsAuthor(index: number): boolean {
    if (!messages[index]?.author) return false;
    return chat?.kind === 'group' ? !followsOwnAuthor(index) : !chat;
  }

  /** Moves to a message, also from outside, such as after searching. */
  export async function goTo(messageId: string, { highlights = false } = {}): Promise<void> {
    chosenId = messageId;
    highlightedId = highlights ? messageId : undefined;
    await tick();
    const article = scroller.querySelector<HTMLElement>(`[data-id="${messageId}"]`);
    article?.focus({ preventScroll: true });
    if (highlights && article) keepInMiddle(article);
    else article?.scrollIntoView({ block: 'nearest' });
  }

  /** Pictures around a message can still be loading, which moves it. Ends when the user acts. */
  function keepInMiddle(article: HTMLElement) {
    const observer = new ResizeObserver(() => {
      if (highlightedId === article.dataset['id']) article.scrollIntoView({ block: 'center' });
      else observer.disconnect();
    });
    observer.observe(content);
    for (const action of ['wheel', 'pointerdown', 'touchmove', 'keydown']) {
      scroller.addEventListener(action, () => observer.disconnect(), { once: true, passive: true });
    }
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

  /** Keeps what is on the screen in place, because otherwise it would move up. */
  async function loadNewer() {
    const show = await conversation.loadNewer();
    // Only now, because somebody can scroll while the messages are loading.
    const article = scroller.querySelector<HTMLElement>('article:last-of-type');
    const top = article?.getBoundingClientRect().top ?? 0;
    show();
    await tick();
    scroller.scrollTop += (article?.getBoundingClientRect().top ?? 0) - top;
  }

  /** The browser reports a little late, when going to a message can have moved everything. */
  function isInView(button: HTMLElement): boolean {
    const [place, view] = [button.getBoundingClientRect(), scroller.getBoundingClientRect()];
    return place.bottom > view.top && place.top < view.bottom;
  }

  /** Loads more as soon as the first or last message comes into view. */
  function whenVisible(load: () => Promise<void>) {
    return (button: HTMLElement) => {
      const observer = new IntersectionObserver(([entry]) => {
        if (entry?.isIntersecting && isInView(button)) void task.run(load);
      });
      observer.observe(button);
      return () => observer.disconnect();
    };
  }

  const loadsOlder = whenVisible(() => conversation.loadOlder());
  const loadsNewer = whenVisible(loadNewer);

  function canAnswer(message: Message): boolean {
    return chat !== undefined && !isReadOnly && !message.isDeleted && !selection?.isActive;
  }

  async function react(message: Message, emoji: string) {
    openedId = undefined;
    if (chat && !isReadOnly) await task.run(() => toggleReaction(chat, message, emoji));
  }

  function closePicker(message: Message, isPicking: boolean) {
    pickingId = isPicking ? message.messageId : undefined;
    if (!isPicking) void goTo(message.messageId);
  }

  function reply(message: Message) {
    openedId = undefined;
    onreply?.(message);
  }

  function select({ messageId }: Message) {
    openedId = undefined;
    selection?.toggle(messageId);
  }

  /** For touch screens; with a mouse, pointing at a message is enough. */
  function handleTap({ target }: MouseEvent) {
    if (!(target instanceof Element) || target.closest('a, button, label, video, audio')) return;
    // A long press selects text, and that should not change anything else.
    if (getSelection()?.isCollapsed === false) return;
    const id = target.closest('article')?.dataset['id'];
    openedId = id === openedId ? undefined : id;
  }

  function move(index: number) {
    const message = messages[Math.max(0, index)];
    if (message) void goTo(message.messageId);
    else onleave?.();
  }

  function act(key: string, index: number): boolean {
    const message = messages[index];
    if (!message) return false;
    const actions: Record<string, () => void> = {
      ArrowUp: () => move(index - 1),
      ArrowDown: () => move(index + 1),
      Home: () => move(0),
      End: () => move(messages.length - 1),
      Escape: () => (selection?.isActive ? selection.stop() : onleave?.()),
      x: () => selection?.toggle(message.messageId),
      Delete: () => ondelete?.(message),
      ...(canAnswer(message) && {
        r: () => onreply?.(message),
        e: () => (pickingId = message.messageId)
      })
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
  <div class="content" bind:this={content}>
    {#if conversation.older}
      {#key conversation.older}
        <button
          class="more"
          disabled={task.isRunning}
          onclick={() => task.run(() => conversation.loadOlder())}
          {@attach loadsOlder}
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
      {@attach (feed) => on(feed, 'click', handleTap)}
    >
      {#each messages as message, index (message.messageId)}
        {#if startsDay(index)}<p class="day">{formatDay(message.sentAt)}</p>{/if}
        <article
          class={{ selecting: selection?.isActive, close: followsOwnAuthor(index) }}
          data-id={message.messageId}
          aria-label={labelOf(message)}
          onfocusin={() => (chosenId = message.messageId)}
          {@attach (article) => {
            article.tabIndex = message.messageId === currentId ? 0 : -1;
          }}
        >
          {#if message.remark === 'chat'}
            <p class="day"><bdi>{message.text}</bdi></p>
          {:else}
            <MessageBubble
              {message}
              chatTitle={chatTitle?.(message)}
              isQuoteDeleted={isDeleted(message.quote?.messageId)}
              canAnswer={canAnswer(message)}
              canSelect={selection?.isActive === false}
              showsAuthor={showsAuthor(index)}
              isCurrent={message.messageId === currentId}
              isOpen={message.messageId === openedId}
              isPicking={message.messageId === pickingId}
              isHighlighted={message.messageId === highlightedId}
              onreply={() => reply(message)}
              onselect={() => select(message)}
              onpick={(isPicking) => closePicker(message, isPicking)}
              onreact={(emoji) => react(message, emoji)}
              onopenquote={(id) => task.run(() => openQuoted(id))}
              onopenreceipts={onopenreceipts && (() => onopenreceipts(message.messageId))}
            />
          {/if}
          {#if selection?.isActive}
            <!-- Covers the whole message, so links and buttons in it do not get in the way. -->
            <label class={{ chosen: selection.has(message.messageId) }}>
              <input
                type="checkbox"
                aria-label="Select {message.author?.name ?? 'You'}: {previewText(message)}"
                checked={selection.has(message.messageId)}
                onchange={() => selection.toggle(message.messageId)}
              />
            </label>
          {/if}
        </article>
      {/each}
    </div>
    {#if conversation.newer}
      {#key conversation.newer}
        <button
          class="more"
          disabled={task.isRunning}
          onclick={() => task.run(loadNewer)}
          {@attach loadsNewer}
        >
          Show newer messages
        </button>
      {/key}
    {/if}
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
    width: 100%;
    max-width: var(--conversation-width);
    margin: 0 auto auto;
    padding: 1rem;
  }

  .messages {
    display: grid;
  }

  article {
    position: relative;
    min-width: 0;
    margin-top: 0.5rem;
    border-radius: 0.9rem;
  }

  .close {
    margin-top: 0.15rem;
  }

  /* Room for the checkbox. */
  .selecting {
    padding-inline-end: 2.25rem;
  }

  label {
    display: flex;
    position: absolute;
    inset: 0 -0.5rem;
    align-items: center;
    justify-content: end;
    padding: 0.6rem;
    border-radius: 0.9rem;
    cursor: pointer;
  }

  label:hover,
  label.chosen {
    background: color-mix(in srgb, var(--accent) 18%, transparent);
  }

  .day {
    justify-self: center;
    padding: 0.5rem;
    color: var(--text-muted);
    font-size: 0.8125rem;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .more {
    display: block;
    margin: 0.5rem auto;
  }

  @media (max-width: 48rem) {
    .content {
      padding: 0.75rem;
    }
  }
</style>
