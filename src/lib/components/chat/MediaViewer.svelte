<script lang="ts">
  import { formatMoment } from '#lib/client/dates.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import type { SharedFile } from '#lib/client/messages/shared-index.ts';
  import Attachment from './Attachment.svelte';
  import IconButton from './IconButton.svelte';
  import MessageText from './MessageText.svelte';

  interface Props {
    /** Newest first. */
    items: readonly SharedFile[];
    onshow: (message: Message) => void;
  }

  let { items, onshow }: Props = $props();

  let dialog: HTMLDialogElement;
  let key = $state<string>();
  /** Going past a video should not fetch it; choosing it should. */
  let chosenKey = $state<string>();
  const index = $derived(items.findIndex((item) => item.key === key));
  const item = $derived(items[index]);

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
  }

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
      {#key item.key}
        <Attachment attachment={item.attachment} showsAtOnce={item.key === chosenKey} />
      {/key}
      {#if item.message.text}
        <div class="text"><MessageText text={item.message.text} /></div>
      {/if}
      <button class="show" onclick={() => show(item.message)}>Show in chat</button>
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

  .viewer {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }

  .show {
    justify-self: start;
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

  /* As large as possible, with everything else still on the screen. */
  dialog :global(:is(img, video)) {
    max-height: calc(100dvh - 20rem);
    margin-inline: auto;
  }

  header :global([aria-disabled='true']) {
    opacity: 0.4;
  }

  .text {
    max-height: 5rem;
    overflow-y: auto;
  }
</style>
