<script lang="ts">
  import { describeReceipts, progressOf } from '#lib/client/messages/receipts.ts';
  import type { ReceiptCounts } from '#lib/shared/messages.ts';
  import Icon from './Icon.svelte';

  interface Props {
    counts: ReceiptCounts;
    tabindex: number;
    /** Shows who it was. Absent where that is not possible. */
    onopen: (() => void) | undefined;
  }

  let { counts, tabindex, onopen }: Props = $props();

  const progress = $derived(progressOf(counts));
  const text = $derived(describeReceipts(counts));
</script>

{#snippet mark()}
  <span class={['mark', progress]}>
    <Icon name={progress === 'sent' ? 'sent' : 'received'} />
    {#if counts.received > 1 && counts.read > 0}{counts.read}/{counts.received}{/if}
  </span>
{/snippet}

{#if onopen && progress !== 'sent'}
  <button
    type="button"
    aria-label="{text}. Show details"
    aria-haspopup="dialog"
    title={text}
    {tabindex}
    onclick={onopen}
  >
    {@render mark()}
  </button>
{:else}
  <span title={text}>{@render mark()}<span class="visually-hidden">{text}</span></span>
{/if}

<style>
  button {
    /* Larger than it looks, to be easy to hit, without making the line higher. */
    margin: -0.5rem;
    padding: 0.5rem;
    min-height: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
  }

  .mark {
    display: flex;
    gap: 0.15rem;
    align-items: center;
    padding-inline: 0.2rem;
    border-radius: 999px;
    line-height: 1.2;
  }

  /* Filled, so that it does not depend on seeing colours. */
  .read {
    background: var(--text-muted);
    color: var(--own);
  }

  .mark :global(svg) {
    width: 1rem;
    height: 1rem;
    stroke-width: 2.2;
  }
</style>
