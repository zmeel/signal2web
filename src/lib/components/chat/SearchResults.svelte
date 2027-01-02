<script lang="ts">
  import { untrack } from 'svelte';
  import { count } from '#lib/client/count.ts';
  import { fold } from '#lib/client/messages/message-index.ts';
  import type { MessageSearch } from '#lib/client/messages/message-search.svelte.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import ChatList from './ChatList.svelte';
  import FoundMessages from './FoundMessages.svelte';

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
</script>

{#if matchingChats.length > 0}
  <h2>Chats</h2>
  <ChatList chats={matchingChats} selectedId={undefined} onselect={(chatId) => onselect(chatId)} />
{/if}
<h2>Messages</h2>
<FailureMessage message={task.failure} />
<p class="muted" role="status">{status}</p>
<FoundMessages
  {query}
  {messages}
  {titleOf}
  onselect={(message) => onselect(message.chatId, message)}
/>

<style>
  h2,
  p {
    padding: 0.5rem 0.85rem 0;
  }

  h2 {
    font-size: 0.875rem;
  }
</style>
