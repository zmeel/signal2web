<script lang="ts">
  import { count } from '#lib/client/count.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import type { StoredConversation } from '#lib/client/whatsapp/stored-conversation.svelte.ts';
  import FoundMessages from '#lib/components/chat/FoundMessages.svelte';

  interface Props {
    query: string;
    conversation: StoredConversation;
    onselect: (message: Message) => void;
  }

  let { query, conversation, onselect }: Props = $props();

  const step = 100;
  const found = $derived(conversation.search(query));
  /** Starts over with every other search. */
  let limit = $derived(query ? step : 0);

  function authorOf({ author, remark }: Message): string {
    return author?.name ?? (remark === 'chat' ? 'WhatsApp' : 'You');
  }
</script>

<div class="content">
  <p class="muted" role="status">{count(found.length, 'message')} found</p>
  <FoundMessages {query} messages={found.slice(0, limit)} titleOf={authorOf} {onselect} />
  {#if found.length > limit}
    <button onclick={() => (limit += step)}>Show more</button>
  {/if}
</div>

<style>
  .content {
    display: grid;
    max-width: var(--conversation-width);
    margin: 0 auto;
    padding: 0.5rem;
  }

  p {
    padding: 0.5rem 0.85rem 0;
  }

  button {
    justify-self: center;
    margin: 0.5rem;
  }
</style>
