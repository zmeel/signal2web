<script lang="ts" module>
  import type { AttachmentContent } from '#lib/shared/messages.ts';

  /** Pictures that somebody may want to see next. */
  export interface Nearby {
    readonly previous: AttachmentContent | undefined;
    readonly next: AttachmentContent | undefined;
    readonly afterNext: AttachmentContent | undefined;
  }
</script>

<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Previews } from '#lib/client/messages/previews.ts';
  import { ReadyPictures } from '#lib/client/messages/ready-pictures.ts';

  interface Props {
    attachment: AttachmentContent;
    nearby: Nearby;
    /** While a finger moves the picture, the ones next to it come into view. */
    isSwiping: boolean;
    /** The previous picture has left the screen, so it cannot stay until this one is ready. */
    hasSwiped: boolean;
    previews: Previews;
  }

  let { attachment, nearby, isSwiping, hasSwiped, previews }: Props = $props();

  /** The previous picture stays for this long, unless the next one is there earlier. */
  const patience = 300;

  const pictures = (() => new ReadyPictures(previews))();
  let shown = $state.raw<HTMLImageElement>();
  let note = $state('');

  function replace(image: HTMLImageElement | undefined, explanation = ''): void {
    shown = image;
    note = image ? '' : explanation;
  }

  const wait = () => replace(undefined, 'Loading…');

  function show(wanted: AttachmentContent): (() => void) | undefined {
    const ready = pictures.findReady(wanted);
    if (ready) return void replace(ready);
    if (hasSwiped) wait();
    return showWhenReady(wanted);
  }

  /** Returns a function for when this picture is no longer the one to show. */
  function showWhenReady(wanted: AttachmentContent): () => void {
    let isWanted = true;
    const timer = setTimeout(wait, patience);
    const stop = () => {
      isWanted = false;
      clearTimeout(timer);
    };
    const finish = (image: HTMLImageElement | undefined, explanation: string) => {
      if (isWanted) replace(image, explanation);
      stop();
    };
    pictures.get(wanted).then(
      (image) => finish(image, 'This kind of picture cannot be shown here, but you can save it.'),
      () => finish(undefined, 'This picture could not be loaded.')
    );
    return stop;
  }

  $effect(() => {
    const { previous, next, afterNext } = nearby;
    pictures.keepOnly([attachment, next, previous, afterNext].filter((one) => one !== undefined));
    return show(attachment);
  });
  onDestroy(() => pictures.keepOnly([]));

  function hang(image: HTMLImageElement | undefined) {
    return (frame: HTMLElement) => frame.replaceChildren(...(image ? [image] : []));
  }

  /** The picture itself is still on the screen when the next one takes longer. */
  function besides(attachment: AttachmentContent | undefined): HTMLImageElement | undefined {
    const image = attachment && pictures.findReady(attachment);
    return image === shown ? undefined : image;
  }
</script>

{#if isSwiping}
  <div class="side previous" aria-hidden="true" {@attach hang(besides(nearby.previous))}></div>
  <div class="side next" aria-hidden="true" {@attach hang(besides(nearby.next))}></div>
{/if}
<div class="frame" {@attach hang(shown)}></div>
<p class="muted" role="status">{note}</p>

<style>
  .frame {
    display: contents;
  }

  :is(.frame, .side) > :global(img) {
    max-width: 100%;
    max-height: 100%;
    border-radius: 0.4rem;
  }

  .side {
    position: absolute;
    display: grid;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    place-items: center;
    width: 100%;
    height: 100%;
  }

  /* The gap is the one that swiping adds as well. */
  .previous {
    right: calc(100% + 16px);
  }

  .next {
    left: calc(100% + 16px);
  }

  p:empty {
    display: none;
  }
</style>
