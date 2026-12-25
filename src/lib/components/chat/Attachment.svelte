<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { fetchMedia, saveAttachment, type Media } from '#lib/client/messages/attachments.ts';
  import { claimsToBeMedia } from '#lib/client/messages/media.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { AttachmentContent } from '#lib/shared/messages.ts';

  let { attachment }: { attachment: AttachmentContent } = $props();

  /** Larger pictures are only fetched on request, to save data and memory. */
  const automaticLimit = 10 * 1024 * 1024;

  const reasons: Record<NonNullable<AttachmentContent['missing']>, string> = {
    too_large: 'too large to store',
    storage_full: 'your storage is full',
    unavailable: 'could not be received',
    not_exported: 'not in the imported export'
  };

  const task = new Task();
  let media = $state.raw<Media>();
  let address = $state('');
  let canPreview = $derived(claimsToBeMedia(attachment.contentType));

  async function show() {
    if (!attachment.stored) return;
    media = await fetchMedia(attachment.stored);
    if (media) address = URL.createObjectURL(media.blob);
    else canPreview = false;
  }

  function formatSize(size: number): string {
    const megabytes = size / 1024 / 1024;
    if (megabytes >= 0.95) return `${megabytes.toFixed(1)} MB`;
    return `${Math.max(1, Math.round(size / 1024))} kB`;
  }

  onMount(() => {
    const isImage = attachment.contentType.startsWith('image/');
    if (canPreview && isImage && attachment.size <= automaticLimit) void task.run(show);
  });
  onDestroy(() => URL.revokeObjectURL(address));
</script>

<div class="attachment">
  {#if attachment.missing}
    <p class="muted"><bdi>{attachment.name}</bdi>: {reasons[attachment.missing]}</p>
  {:else}
    {#if media?.kind === 'image'}
      <img src={address} alt={attachment.name} />
    {:else if media?.kind === 'video'}
      <!-- svelte-ignore a11y_media_has_caption -->
      <video src={address} controls aria-label={attachment.name}></video>
    {:else if media?.kind === 'audio'}
      <audio src={address} controls aria-label={attachment.name}></audio>
    {/if}
    <div class="row">
      <span class="muted name"><bdi>{attachment.name}</bdi> · {formatSize(attachment.size)}</span>
      {#if canPreview && !media}
        <button disabled={task.isRunning} onclick={() => task.run(show)}>
          Show <span class="visually-hidden">{attachment.name}</span>
        </button>
      {/if}
      <button disabled={task.isRunning} onclick={() => task.run(() => saveAttachment(attachment))}>
        Save <span class="visually-hidden">{attachment.name}</span>
      </button>
    </div>
    <FailureMessage message={task.failure} />
  {/if}
</div>

<style>
  .attachment {
    display: grid;
    gap: 0.35rem;
  }

  img,
  video {
    display: block;
    max-width: 100%;
    max-height: 22rem;
    border-radius: 0.4rem;
  }

  audio {
    max-width: 100%;
  }

  .name {
    flex: 1;
    min-width: 8rem;
    overflow-wrap: anywhere;
  }

  button {
    min-height: 2rem;
    padding: 0.15rem 0.75rem;
    background: none;
    font-size: 0.875rem;
  }
</style>
