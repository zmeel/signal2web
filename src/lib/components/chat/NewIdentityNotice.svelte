<script lang="ts">
  import { callApi } from '#lib/client/api.ts';
  import type { Chat } from '#lib/client/messages/open-sealed.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  let { chat }: { chat: Chat } = $props();

  const task = new Task();

  function accept() {
    const { chatId, address } = chat;
    return callApi('POST', `/api/chats/${chatId}/identity`, { address });
  }
</script>

<section class="stack" aria-labelledby="identity-title">
  <h2 id="identity-title">The safety number with {chat.title} changed</h2>
  <p>
    This happens when someone gets a new phone or installs Signal again. It can also mean that
    someone tries to intercept your conversation. If in doubt, call them first.
  </p>
  <p>New messages wait until you accept. They then appear within a few minutes.</p>
  <FailureMessage message={task.failure} />
  <div class="row">
    <button disabled={task.isRunning} onclick={() => task.run(accept)}>
      Accept the new safety number
    </button>
  </div>
</section>

<style>
  section {
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--highlight);
    font-size: 0.9375rem;
  }

  h2 {
    font-size: 1rem;
  }
</style>
