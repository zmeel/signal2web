<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { fetchMedia, type Media } from '#lib/client/messages/attachments.ts';
  import { claimsToBeMedia, isSmallPicture } from '#lib/client/messages/media.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { AttachmentContent } from '#lib/shared/messages.ts';
  import AttachmentDetails from './AttachmentDetails.svelte';

  interface Props {
    attachment: AttachmentContent;
    /** For something that the user chose to see. */
    showsAtOnce?: boolean;
  }

  let { attachment, showsAtOnce = false }: Props = $props();

  const reasons: Record<NonNullable<AttachmentContent['missing']>, string> = {
    too_large: 'too large to store',
    storage_full: 'your storage is full',
    unavailable: 'could not be received',
    not_exported: 'not in the imported export',
    damaged: 'damaged in the imported export'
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

  onMount(() => {
    if (canPreview && (showsAtOnce || isSmallPicture(attachment))) void task.run(show);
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
    <AttachmentDetails {attachment}>
      {#if canPreview && !media}
        <button disabled={task.isRunning} onclick={() => task.run(show)}>
          Show <span class="visually-hidden">{attachment.name}</span>
        </button>
      {/if}
    </AttachmentDetails>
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
</style>
