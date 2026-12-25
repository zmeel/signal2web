<script lang="ts">
  import { callApi } from '#lib/client/api.ts';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import { withRecentSignIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  let { mailbox, onremoved }: { mailbox: Mailbox; onremoved: () => void } = $props();

  const task = new Task();

  async function remove() {
    await withRecentSignIn(() => callApi('DELETE', '/api/signal/account'));
    onremoved();
    await mailbox.loadChats();
  }
</script>

<div class="stack">
  <p class="muted">Demo version: all people and messages here are invented.</p>
  <FailureMessage message={task.failure} />
  {#if mailbox.isLoaded && mailbox.chats.length === 0}
    <p>There are no chats yet.</p>
    <button
      class="primary"
      disabled={task.isRunning}
      onclick={() => task.run(() => callApi('POST', '/api/demo/account'))}
    >
      Add demo chats
    </button>
  {:else if mailbox.isLoaded}
    <div class="row">
      <button onclick={() => task.run(() => callApi('POST', '/api/demo/messages'))}>
        Receive a demo message
      </button>
      <ConfirmButton
        label="Remove demo chats"
        question="Remove all demo chats?"
        consequence="All chats, messages and attachments stored here are permanently deleted."
        onconfirm={remove}
      />
    </div>
  {/if}
</div>

<style>
  .stack {
    gap: 0.5rem;
    padding: 0.75rem;
    border-top: 1px solid var(--border);
  }

  .row :global(button) {
    min-height: 2.25rem;
    padding: 0.25rem 0.75rem;
    font-size: 0.875rem;
  }
</style>
