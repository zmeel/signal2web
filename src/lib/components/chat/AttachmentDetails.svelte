<script lang="ts">
  import type { Snippet } from 'svelte';
  import { saveAttachment } from '#lib/client/messages/attachments.ts';
  import { formatSize } from '#lib/client/count.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { AttachmentContent } from '#lib/shared/messages.ts';

  interface Props {
    attachment: AttachmentContent;
    /** Other things to do with the file. */
    children?: Snippet;
  }

  let { attachment, children }: Props = $props();

  const task = new Task();
</script>

<div class="row">
  <span class="muted name"><bdi>{attachment.name}</bdi> · {formatSize(attachment.size)}</span>
  {@render children?.()}
  <button disabled={task.isRunning} onclick={() => task.run(() => saveAttachment(attachment))}>
    Save <span class="visually-hidden">{attachment.name}</span>
  </button>
</div>
<FailureMessage message={task.failure} />

<style>
  .name {
    flex: 1;
    min-width: 8rem;
    overflow-wrap: anywhere;
  }

  .row > :global(button) {
    min-height: 2rem;
    padding: 0.15rem 0.75rem;
    background: none;
    font-size: 0.875rem;
  }
</style>
