<script lang="ts">
  import { formatMoment } from '#lib/client/dates.ts';
  import { isSmallPicture } from '#lib/client/messages/media.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import type { Previews } from '#lib/client/messages/previews.ts';
  import type { SharedFile } from '#lib/client/messages/shared-index.ts';
  import { followSwipes } from '#lib/client/swipes.ts';
  import Attachment from './Attachment.svelte';
  import AttachmentDetails from './AttachmentDetails.svelte';
  import IconButton from './IconButton.svelte';
  import MessageText from './MessageText.svelte';
  import ViewedPicture, { type Nearby } from './ViewedPicture.svelte';

  interface Props {
    /** Newest first. */
    items: readonly SharedFile[];
    previews: Previews;
    onshow: (message: Message) => void;
  }

  let { items, previews, onshow }: Props = $props();

  let dialog: HTMLDialogElement;
  let key = $state<string>();
  /** Going past a video should not fetch it; choosing it should. */
  let chosenKey = $state<string>();
  const index = $derived(items.findIndex((item) => item.key === key));
  const item = $derived(items[index]);
  /** Most people go on in the direction of older pictures, so there it looks further. */
  const nearby = $derived<Nearby>({
    previous: findPicture(index - 1),
    next: findPicture(index + 1),
    afterNext: findPicture(index + 2)
  });
  let isSwiping = $state(false);
  let hasSwiped = $state(false);

  function findPicture(place: number) {
    const attachment = items[place]?.attachment;
    return attachment && isSmallPicture(attachment) ? attachment : undefined;
  }

  export function open(chosen: SharedFile): void {
    key = chosen.key;
    chosenKey = chosen.key;
    dialog.showModal();
  }

  // The message can be deleted, or disappear, while somebody is looking at it.
  $effect(() => {
    if (key && !item) dialog.close();
  });

  function move(step: number) {
    key = items[index + step]?.key ?? key;
    chosenKey = undefined;
    hasSwiped = false;
  }

  const swiping = followSwipes({
    canGo: (step) => items[index + step] !== undefined,
    onstart: () => (isSwiping = true),
    onend(step) {
      isSwiping = false;
      if (!step) return;
      move(step);
      hasSwiped = true;
    }
  });

  function handleKey(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    // In a video, these keys go to another moment.
    if (!step || event.target instanceof HTMLMediaElement) return;
    event.preventDefault();
    move(step);
  }

  function show(message: Message) {
    dialog.close();
    onshow(message);
  }
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="viewer-title"
  onclose={() => (key = undefined)}
  onkeydown={handleKey}
>
  {#if item}
    <div class="viewer">
      <header>
        <div class="titles">
          <h2 id="viewer-title"><bdi>{item.message.author?.name ?? 'You'}</bdi></h2>
          <p class="muted" role="status">
            {formatMoment(item.message.sentAt)} ·
            <span>{index + 1} of {items.length}</span>
          </p>
        </div>
        <IconButton
          icon="previous"
          label="Previous"
          aria-disabled={index === 0}
          onclick={() => move(-1)}
        />
        <IconButton
          icon="next"
          label="Next"
          aria-disabled={index === items.length - 1}
          onclick={() => move(1)}
        />
        <IconButton icon="close" label="Close" onclick={() => dialog.close()} />
      </header>
      <div class="stage">
        <div class="strip" {@attach swiping}>
          {#if isSmallPicture(item.attachment)}
            <ViewedPicture
              attachment={item.attachment}
              {nearby}
              {isSwiping}
              {hasSwiped}
              {previews}
            />
          {:else}
            {#key item.key}
              <Attachment attachment={item.attachment} showsAtOnce={item.key === chosenKey} />
            {/key}
          {/if}
        </div>
      </div>
      <footer>
        <div class="details">
          {#if isSmallPicture(item.attachment)}
            <AttachmentDetails attachment={item.attachment} />
          {/if}
        </div>
        <button onclick={() => show(item.message)}>Show in chat</button>
      </footer>
      <div class="text"><MessageText text={item.message.text} /></div>
    </div>
  {/if}
</dialog>

<style>
  dialog {
    width: min(60rem, 100vw - 1.5rem);
    max-width: none;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--text);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.6);
  }

  /* Always the same size, so that nothing moves on the way from one picture to the next. */
  .viewer {
    --height: min(60rem, 100dvh - 5rem);

    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    height: var(--height);
  }

  .stage {
    flex: 1;
    min-height: 0;
    overflow: hidden auto;
  }

  .strip {
    position: relative;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    height: 100%;
  }

  footer {
    display: flex;
    gap: 0.5rem;
    align-items: center;
  }

  .details {
    flex: 1;
    min-width: 0;
  }

  .details :global(.row) {
    flex-wrap: nowrap;
  }

  .details :global(.name) {
    overflow: hidden;
    min-width: 0;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  header {
    display: flex;
    gap: 0.25rem;
    align-items: center;
  }

  .titles {
    flex: 1;
    min-width: 0;
  }

  .titles span {
    white-space: nowrap;
  }

  h2 {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* A video comes with its own name and buttons, which have to fit as well. */
  .stage :global(video) {
    max-height: calc(var(--height) - 15rem);
    margin-inline: auto;
  }

  header :global([aria-disabled='true']) {
    opacity: 0.4;
  }

  .text {
    flex: none;
    height: 3rem;
    overflow-y: auto;
  }

  /* On a phone, only some dates need a second line. */
  @media (max-width: 30rem) {
    .titles p {
      min-height: 2lh;
    }
  }

  @media (max-height: 30rem) {
    .viewer {
      gap: 0.35rem;
    }

    .text {
      height: 1.5rem;
    }
  }
</style>
