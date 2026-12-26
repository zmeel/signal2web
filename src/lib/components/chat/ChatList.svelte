<script lang="ts">
  import { formatRecent } from '#lib/client/dates.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { previewText } from '#lib/client/messages/outgoing.ts';
  import type { Selection } from '#lib/client/messages/selection.svelte.ts';
  import { onKey } from '#lib/client/on-key.ts';
  import Avatar from './Avatar.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    chats: readonly Chat[];
    selectedId: string | undefined;
    /** Leave out where chats cannot be selected. */
    selection?: Selection;
    onselect: (chatId: string) => void;
  }

  let { chats, selectedId, selection, onselect }: Props = $props();

  function preview(chat: Chat, message: Message): string {
    const text = previewText(message);
    if (!message.author) return `You: ${text}`;
    return chat.kind === 'group' ? `${message.author.name}: ${text}` : text;
  }

  function open(chatId: string) {
    if (selection?.isActive) selection.toggle(chatId);
    else onselect(chatId);
  }

  function handleKey(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const { chat } = (event.target as HTMLElement).dataset;
    if (event.key === 'x' && chat) selection?.toggle(chat);
    else if (event.key === 'Escape') selection?.stop();
    else moveFocus(event);
  }

  /** The arrow keys move between chats; Tab reaches them too. */
  function moveFocus(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const list = event.currentTarget as HTMLElement;
    if (!step) return;
    event.preventDefault();
    const buttons = [...list.querySelectorAll('button')];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[index + step]?.focus();
  }
</script>

<ul aria-label="Chats" {@attach onKey(handleKey)}>
  {#each chats as chat (chat.chatId)}
    <li>
      <button
        data-chat={chat.chatId}
        aria-current={chat.chatId === selectedId ? 'true' : undefined}
        aria-pressed={selection?.isActive ? selection.has(chat.chatId) : undefined}
        onclick={() => open(chat.chatId)}
      >
        {#if selection?.isActive}
          <span class={{ box: true, checked: selection.has(chat.chatId) }}></span>
        {/if}
        <Avatar name={chat.title} address={chat.address} />
        <span class="lines">
          <span class="line">
            <strong><bdi>{chat.title}</bdi></strong>
            <time datetime={new Date(chat.lastMessageAt).toISOString()}>
              {formatRecent(chat.lastMessageAt)}
            </time>
          </span>
          <span class="line">
            <span class="preview" dir="auto">
              {chat.latest ? preview(chat, chat.latest) : ''}
            </span>
            {#if chat.isPinned}
              <span class="pinned">
                <Icon name="pin" />
                <span class="visually-hidden">pinned</span>
              </span>
            {/if}
            {#if chat.unread > 0}
              <span class="unread">
                {chat.unread > 99 ? '99+' : chat.unread}
                <span class="visually-hidden">unread</span>
              </span>
            {/if}
          </span>
        </span>
      </button>
    </li>
  {/each}
</ul>

<style>
  ul {
    margin: 0;
    padding: 0.25rem;
    list-style: none;
  }

  button {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    width: 100%;
    padding: 0.6rem;
    border: 0;
    background: none;
    text-align: start;
  }

  button:hover {
    background: var(--shade);
  }

  button[aria-current] {
    background: var(--own);
  }

  .box {
    flex: none;
    width: 1.15rem;
    height: 1.15rem;
    border: 2px solid var(--control-border);
    border-radius: 0.3rem;
  }

  .box.checked {
    border-color: var(--accent);
    background: var(--accent);
    box-shadow: inset 0 0 0 2px var(--raised);
  }

  .lines {
    display: grid;
    flex: 1;
    min-width: 0;
  }

  .line {
    display: flex;
    gap: 0.5rem;
    align-items: center;
    justify-content: space-between;
    min-width: 0;
  }

  strong,
  .preview {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .preview,
  time {
    color: var(--text-muted);
    font-size: 0.875rem;
  }

  time {
    flex: none;
  }

  .preview {
    flex: 1;
  }

  .pinned {
    flex: none;
    color: var(--text-muted);
  }

  .pinned :global(svg) {
    width: 1.1rem;
    height: 1.1rem;
  }

  .unread {
    flex: none;
    min-width: 1.4rem;
    padding: 0 0.4rem;
    border-radius: 0.7rem;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 0.8125rem;
    font-weight: 600;
    text-align: center;
  }
</style>
