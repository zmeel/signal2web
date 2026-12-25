<script lang="ts">
  import { untrack } from 'svelte';
  import { count } from '#lib/client/count.ts';
  import { formatRecent } from '#lib/client/dates.ts';
  import { fold } from '#lib/client/messages/message-index.ts';
  import type { MessageSearch } from '#lib/client/messages/message-search.svelte.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { previewText } from '#lib/client/messages/outgoing.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import ChatList from './ChatList.svelte';

  interface Props {
    query: string;
    search: MessageSearch;
    chats: readonly Chat[];
    onselect: (chatId: string, message?: Message) => void;
  }

  let { query, search, chats, onselect }: Props = $props();

  const task = new Task();
  const matchingChats = $derived(chats.filter(({ title }) => fold(title).includes(fold(query))));
  const messages = $derived(search.find(query));
  const status = $derived(
    search.isComplete
      ? `${count(messages.length, 'message')} found`
      : `Searching… ${search.checked} messages checked`
  );

  // Again after an interruption, when the search has to start over.
  $effect(() => {
    if (!search.isComplete) untrack(() => void task.run(() => search.load()));
  });

  function titleOf({ chatId }: Message): string {
    return chats.find((chat) => chat.chatId === chatId)?.title ?? '';
  }

  /** The part of the text around the first match, so it is visible in one line. */
  function excerpt(message: Message): string {
    const text = previewText(message);
    const [word = ''] = fold(query.trim()).split(/\s+/);
    const start = fold(text).indexOf(word) - 20;
    // Continues to the next space, so the excerpt does not begin inside a word.
    return start > 0 ? `…${text.slice(start).replace(/^\S*\s/, '')}` : text;
  }
</script>

{#if matchingChats.length > 0}
  <h2>Chats</h2>
  <ChatList chats={matchingChats} selectedId={undefined} onselect={(chatId) => onselect(chatId)} />
{/if}
<h2>Messages</h2>
<FailureMessage message={task.failure} />
<p class="muted" role="status">{status}</p>
<ul aria-label="Found messages">
  {#each messages as message (message.messageId)}
    <li>
      <button onclick={() => onselect(message.chatId, message)}>
        <span class="line">
          <strong><bdi>{titleOf(message)}</bdi></strong>
          <span class="muted">
            {message.isArchived ? 'Archived · ' : ''}{formatRecent(message.sentAt)}
          </span>
        </span>
        <span class="excerpt" dir="auto">{excerpt(message)}</span>
      </button>
    </li>
  {/each}
</ul>

<style>
  h2,
  p {
    padding: 0.5rem 0.85rem 0;
  }

  h2 {
    font-size: 0.875rem;
  }

  ul {
    margin: 0;
    padding: 0.25rem;
    list-style: none;
  }

  button {
    width: 100%;
    padding: 0.5rem 0.6rem;
    border: 0;
    background: none;
    text-align: start;
  }

  button:hover {
    background: light-dark(rgb(0 0 0 / 0.04), rgb(255 255 255 / 0.05));
  }

  .line {
    display: flex;
    gap: 0.5rem;
    justify-content: space-between;
  }

  .excerpt {
    display: -webkit-box;
    overflow: hidden;
    color: var(--text-muted);
    font-size: 0.875rem;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
</style>
