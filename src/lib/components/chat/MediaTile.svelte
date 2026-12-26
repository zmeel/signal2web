<script lang="ts">
  import { formatMoment } from '#lib/client/dates.ts';
  import { isSmallPicture } from '#lib/client/messages/media.ts';
  import type { Previews } from '#lib/client/messages/previews.ts';
  import type { SharedFile } from '#lib/client/messages/shared-index.ts';
  import Icon from './Icon.svelte';

  interface Props {
    item: SharedFile;
    previews: Previews;
    onopen: () => void;
  }

  let { item, previews, onopen }: Props = $props();

  const isVideo = $derived(item.attachment.contentType.startsWith('video/'));
  const label = $derived.by(() => {
    const { author, sentAt } = item.message;
    return `${isVideo ? 'Video' : 'Picture'} from ${author?.name ?? 'you'}, ${formatMoment(sentAt)}`;
  });
  let address = $state('');
  /** Whether an icon takes the place of the picture. */
  let hasNoPreview = $state(false);
  let timer: ReturnType<typeof setTimeout>;

  /** Shorter than this, somebody is only scrolling past. */
  const shortestLook = 100;

  async function load(signal: AbortSignal) {
    const { stored } = item.attachment;
    const isPossible = stored && isSmallPicture(item.attachment);
    // After a failure, the next time that it comes into view is another chance.
    const picture = isPossible && (await previews.get(stored, signal).catch(() => undefined));
    if (signal.aborted) return;
    hasNoPreview = !picture;
    if (picture) address = URL.createObjectURL(picture);
  }

  function release() {
    URL.revokeObjectURL(address);
    address = '';
  }

  /** Only pictures in and near the visible part are in use, because a chat can have thousands. */
  function followView(tile: HTMLElement) {
    let loading = new AbortController();
    const update = (isNear: boolean) => {
      clearTimeout(timer);
      loading.abort();
      release();
      loading = new AbortController();
      if (isNear) timer = setTimeout(load, shortestLook, loading.signal);
    };
    const observer = new IntersectionObserver(
      (entries) => update(entries.at(-1)?.isIntersecting === true),
      { root: tile.closest('.scroller'), rootMargin: '50% 0px' }
    );
    observer.observe(tile);
    return () => {
      observer.disconnect();
      update(false);
    };
  }
</script>

<button aria-label={label} title={label} onclick={onopen} {@attach followView}>
  {#if address}
    <img src={address} alt="" />
  {:else if hasNoPreview}
    <Icon name={isVideo ? 'play' : 'media'} />
  {/if}
</button>

<style>
  button {
    display: grid;
    place-items: center;
    overflow: hidden;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border-color: var(--border);
    background: var(--shade);
    color: var(--text-muted);
  }

  img {
    width: 100%;
    height: 100%;
    min-height: 0;
    object-fit: cover;
  }
</style>
