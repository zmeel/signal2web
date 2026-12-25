<script lang="ts">
  import { onMount } from 'svelte';
  import { callApi } from '#lib/client/api.ts';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import { withRecentSignIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { AccountStatus } from '#lib/shared/linking.ts';
  import LinkButton from './LinkButton.svelte';

  let { mailbox, onremoved }: { mailbox: Mailbox; onremoved: () => void } = $props();

  const task = new Task();
  let account = $state.raw<AccountStatus>();
  /** An account that works needs no attention here. */
  const isVisible = $derived(
    task.failure || (account && (!account.isLinked || account.isDemo || account.isMissing))
  );

  onMount(() => void task.run(load));

  async function load() {
    account = await callApi<AccountStatus>('GET', '/api/signal/account');
  }

  function afterLinking() {
    void task.run(async () => {
      await load();
      await mailbox.loadChats();
    });
  }

  async function addDemo() {
    await callApi('POST', '/api/demo/account');
    await load();
  }

  async function removeDemo() {
    await withRecentSignIn(() => callApi('DELETE', '/api/signal/account'));
    onremoved();
    await load();
    await mailbox.loadChats();
  }
</script>

{#if isVisible}
  <div class="stack">
    <FailureMessage message={task.failure} />
    {#if account?.isDemoServer || account?.isDemo}
      <p class="muted">Demo version: all people and messages here are invented.</p>
    {/if}
    {#if account?.isDemo}
      <div class="row">
        {#if account.isDemoServer}
          <button onclick={() => task.run(() => callApi('POST', '/api/demo/messages'))}>
            Receive a demo message
          </button>
        {:else}
          <p>Remove the demo chats to link your own Signal account.</p>
        {/if}
        <ConfirmButton
          label="Remove demo chats"
          question="Remove all demo chats?"
          consequence="All chats, messages and attachments stored here are permanently deleted."
          onconfirm={removeDemo}
        />
      </div>
    {:else if account?.isDemoServer}
      <p>There are no chats yet.</p>
      <button class="primary" disabled={task.isRunning} onclick={() => task.run(addDemo)}>
        Add demo chats
      </button>
    {:else if account?.isMissing}
      <p>Signal2Web is no longer linked to your phone. Your stored messages are still here.</p>
      <LinkButton label="Link again" onlinked={afterLinking} />
    {:else if account}
      <p>Link your Signal account to see your chats here.</p>
      <LinkButton label="Link Signal account" onlinked={afterLinking} />
    {/if}
  </div>
{/if}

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
