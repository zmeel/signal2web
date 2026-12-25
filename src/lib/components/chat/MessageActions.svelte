<script lang="ts">
  import { count } from '#lib/client/count.ts';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import {
    canDeleteForEveryone,
    deleteForEveryone,
    deleteHere,
    setArchived
  } from '#lib/client/messages/organise.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  interface Props {
    mailbox: Mailbox;
    messages: readonly Message[];
    isArchived: boolean;
    ondone: () => void;
  }

  let { mailbox, messages, isArchived, ondone }: Props = $props();

  const archiving = new Task();
  const deletion = new Task();
  let dialog = $state<HTMLDialogElement | null>(null);
  /** Fixed when the dialog opens, so nothing else is deleted than what was asked. */
  let targets = $state.raw<readonly Message[]>([]);
  const subject = $derived(
    targets.length === 1 ? 'this message' : count(targets.length, 'message')
  );
  const isRemotePossible = $derived(targets.every(canDeleteForEveryone));

  export function askDeletion(): void {
    if (messages.length === 0) return;
    targets = messages;
    deletion.failure = '';
    dialog?.showModal();
  }

  async function archive() {
    const ids = messages.map(({ messageId }) => messageId);
    if (await archiving.run(() => setArchived('messages', ids, !isArchived))) ondone();
  }

  async function removeForEveryone() {
    for (const message of targets) {
      const chat = mailbox.find(message.chatId);
      if (chat) await deleteForEveryone(chat, message);
      // Trying again after a failure continues with what is left.
      targets = targets.filter((one) => one !== message);
    }
  }

  function removeHere() {
    const ids = targets.map(({ messageId }) => messageId);
    return deleteHere('messages', ids);
  }

  async function confirm(action: () => Promise<void>) {
    if (!(await deletion.run(action))) return;
    dialog?.close();
    ondone();
  }
</script>

<button disabled={archiving.isRunning || messages.length === 0} onclick={archive}>
  {isArchived ? 'Restore' : 'Archive'}
</button>
<button class="danger" disabled={messages.length === 0} onclick={askDeletion}>Delete…</button>
<FailureMessage message={archiving.failure} />

<dialog bind:this={dialog} aria-labelledby="deletion-title">
  <div class="stack">
    <h2 id="deletion-title">Delete {subject}?</h2>
    <FailureMessage message={deletion.failure} />
    <section>
      <h3>Only here</h3>
      <p id="deletion-here">
        Permanently deletes {subject} from this server, with any attachments. Your phone and other people
        keep their own copies.
      </p>
      <button
        class="danger"
        aria-describedby="deletion-here"
        disabled={deletion.isRunning}
        onclick={() => confirm(removeHere)}
      >
        Delete here
      </button>
    </section>
    <section>
      <h3>For everyone</h3>
      {#if isRemotePossible}
        <p id="deletion-everyone">
          Also deletes {subject} from your phone and for everyone in the chat. They may have read it already,
          and they can see that something was deleted.
        </p>
        <button
          class="danger"
          aria-describedby="deletion-everyone"
          disabled={deletion.isRunning}
          onclick={() => confirm(removeForEveryone)}
        >
          Delete for everyone
        </button>
      {:else}
        <p class="muted">Signal only allows this for your own messages of the last 24 hours.</p>
      {/if}
    </section>
    <div class="row"><button onclick={() => dialog?.close()}>Cancel</button></div>
  </div>
</dialog>

<style>
  dialog {
    max-width: 30rem;
    padding: 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--text);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }

  section {
    display: grid;
    gap: 0.5rem;
    justify-items: start;
    padding: 0.9rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }

  h3 {
    margin: 0;
    font-size: 1rem;
  }
</style>
