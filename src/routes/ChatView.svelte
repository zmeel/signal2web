<script lang="ts">
  import { onMount } from 'svelte';
  import { callApi } from '#lib/client/api.ts';
  import { formatMoment } from '#lib/client/dates.ts';
  import type { KeyPair } from '#lib/client/keys/key-pair.ts';
  import { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import { withRecentSignIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import MessageList from './MessageList.svelte';

  let { keyPair }: { keyPair: KeyPair } = $props();

  const task = new Task();
  // The key cannot change while this component exists.
  const mailbox = (() => new Mailbox(keyPair))();
  let isLinked = $state<boolean>();

  async function load() {
    ({ isLinked } = await callApi<{ isLinked: boolean }>('GET', '/api/signal/account'));
    await mailbox.loadChats();
  }

  async function addDemo() {
    await callApi('POST', '/api/demo/account');
    isLinked = true;
  }

  async function removeDemo() {
    await withRecentSignIn(() => callApi('DELETE', '/api/signal/account'));
    isLinked = false;
    mailbox.clear();
  }

  onMount(() => {
    void task.run(load);
    return mailbox.listen();
  });
</script>

<p class="muted">Demo version: all people and messages here are invented.</p>
<FailureMessage message={task.failure} />

{#if isLinked === false}
  <p>There are no chats yet.</p>
  <button class="primary" disabled={task.isRunning} onclick={() => task.run(addDemo)}>
    Add demo chats
  </button>
{:else if isLinked}
  <div class="card">
    <ul class="rows" aria-label="Chats">
      {#each mailbox.chats as chat (chat.chatId)}
        <li>
          <button
            aria-pressed={chat.chatId === mailbox.selectedId}
            onclick={() => task.run(() => mailbox.select(chat.chatId))}
          >
            {chat.title}
          </button>
          <span class="muted">{formatMoment(chat.lastMessageAt)}</span>
        </li>
      {/each}
    </ul>
  </div>
  {#if mailbox.selected}<MessageList {mailbox} title={mailbox.selected.title} />{/if}
  <div class="row">
    <button onclick={() => task.run(() => callApi('POST', '/api/demo/messages'))}>
      Receive a demo message
    </button>
    <ConfirmButton
      label="Remove demo chats"
      question="Remove all demo chats?"
      consequence="All chats, messages and attachments stored here are permanently deleted."
      onconfirm={removeDemo}
    />
  </div>
{/if}
