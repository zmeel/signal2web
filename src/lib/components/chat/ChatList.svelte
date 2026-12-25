<script lang="ts">
  import { formatRecent } from '#lib/client/dates.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { previewText } from '#lib/client/messages/outgoing.ts';
  import { onKey } from '#lib/client/on-key.ts';
  import Avatar from './Avatar.svelte';

  interface Props {
    chats: readonly Chat[];
    selectedId: string | undefined;
    onselect: (chatId: string) => void;
  }

  let { chats, selectedId, onselect }: Props = $props();

  function preview(chat: Chat, message: Message): string {
    const text = previewText(message);
    if (!message.author) return `You: ${text}`;
    return chat.kind === 'group' ? `${message.author.name}: ${text}` : text;
  }

  /** The arrow keys move between chats; Tab reaches them too. */
  function moveFocus(event: KeyboardEvent) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    const list = event.currentTarget as HTMLElement;
    if (!step || event.altKey) return;
    event.preventDefault();
    const buttons = [...list.querySelectorAll('button')];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[index + step]?.focus();
  }
</script>

<ul aria-label="Chats" {@attach onKey(moveFocus)}>
  {#each chats as chat (chat.chatId)}
    <li>
      <button
        data-chat={chat.chatId}
        aria-current={chat.chatId === selectedId ? 'true' : undefined}
        onclick={() => onselect(chat.chatId)}
      >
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
    background: light-dark(rgb(0 0 0 / 0.04), rgb(255 255 255 / 0.05));
  }

  button[aria-current] {
    background: var(--own);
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
