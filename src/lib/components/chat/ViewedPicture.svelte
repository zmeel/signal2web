<script lang="ts">
  import { onDestroy } from 'svelte';
  import type { Previews } from '#lib/client/messages/previews.ts';
  import { ReadyPictures } from '#lib/client/messages/ready-pictures.ts';
  import type { AttachmentContent } from '#lib/shared/messages.ts';

  interface Props {
    attachment: AttachmentContent;
    /** Pictures that somebody may want to see next. */
    nearby: readonly AttachmentContent[];
    previews: Previews;
  }

  let { attachment, nearby, previews }: Props = $props();

  /** The previous picture stays for this long, unless the next one is there earlier. */
  const patience = 300;

  const pictures = (() => new ReadyPictures(previews))();
  let shown = $state.raw<HTMLImageElement>();
  let note = $state('');

  function replace(image: HTMLImageElement | undefined, explanation = ''): void {
    shown = image;
    note = image ? '' : explanation;
  }

  function show(wanted: AttachmentContent): () => void {
    let isWanted = true;
    const timer = setTimeout(() => replace(undefined, 'Loading…'), patience);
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
    pictures.keepOnly([attachment, ...nearby]);
    return show(attachment);
  });
  onDestroy(() => pictures.keepOnly([]));

  function hang(frame: HTMLElement): void {
    frame.replaceChildren(...(shown ? [shown] : []));
  }
</script>

<div class="frame" {@attach hang}></div>
<p class="muted" role="status">{note}</p>

<style>
  .frame {
    display: contents;
  }

  .frame > :global(img) {
    max-width: 100%;
    max-height: 100%;
    border-radius: 0.4rem;
  }

  p:empty {
    display: none;
  }
</style>
