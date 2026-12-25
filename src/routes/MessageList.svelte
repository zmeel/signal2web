<script lang="ts">
  import { formatMoment } from '#lib/client/dates.ts';
  import { saveAttachment } from '#lib/client/messages/attachments.ts';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { AttachmentContent } from '#lib/shared/messages.ts';

  let { mailbox, title }: { mailbox: Mailbox; title: string } = $props();

  const task = new Task();

  const reasons: Record<NonNullable<AttachmentContent['missing']>, string> = {
    too_large: 'too large to store',
    storage_full: 'your storage is full',
    unavailable: 'could not be received'
  };
</script>

<section class="card stack" aria-labelledby="chat-title">
  <h2 id="chat-title">{title}</h2>
  <FailureMessage message={task.failure} />
  {#if mailbox.older}
    <button disabled={task.isRunning} onclick={() => task.run(() => mailbox.loadOlder())}>
      Show older messages
    </button>
  {/if}
  <ol class="rows" aria-live="polite">
    {#each mailbox.messages as message (message.messageId)}
      <li>
        <div>
          <strong>{message.authorName ?? 'You'}</strong>
          <p>{message.text}</p>
          {#each message.attachments as attachment, index (index)}
            {#if attachment.missing}
              <p class="muted">{attachment.name}: {reasons[attachment.missing]}</p>
            {:else}
              <button
                disabled={task.isRunning}
                onclick={() => task.run(() => saveAttachment(attachment))}
              >
                Save {attachment.name}
              </button>
            {/if}
          {/each}
        </div>
        <span class="muted">{formatMoment(message.sentAt)}</span>
      </li>
    {/each}
  </ol>
</section>

<style>
  ol {
    width: 100%;
  }

  p {
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
</style>
