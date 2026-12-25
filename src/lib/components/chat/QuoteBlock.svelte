<script lang="ts">
  interface Props {
    authorName: string | undefined;
    text: string;
    /** Absent when there is no original to go to. */
    onopen?: (() => void) | undefined;
  }

  let { authorName, text, onopen }: Props = $props();
</script>

{#snippet content()}
  <strong><bdi>{authorName ?? 'You'}</bdi></strong>
  <span class="text" dir="auto">{text}</span>
{/snippet}

{#if onopen}
  <button type="button" class="quote" title="Go to this message" onclick={onopen}>
    {@render content()}
  </button>
{:else}
  <div class="quote">{@render content()}</div>
{/if}

<style>
  .quote {
    display: block;
    width: 100%;
    min-height: 0;
    padding: 0.35rem 0.6rem;
    border: 0;
    border-left: 3px solid var(--accent);
    border-radius: 0.35rem;
    background: light-dark(rgb(0 0 0 / 0.05), rgb(255 255 255 / 0.08));
    color: inherit;
    font-size: 0.875rem;
    text-align: start;
  }

  strong,
  .text {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  strong {
    display: block;
    white-space: nowrap;
  }

  /* Enough to recognise the message. The rest is one click away. */
  .text {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow-wrap: anywhere;
  }
</style>
