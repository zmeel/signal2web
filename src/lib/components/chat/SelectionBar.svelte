<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Selection } from '#lib/client/messages/selection.svelte.ts';

  interface Props {
    label: string;
    selection: Selection;
    /** Everything that can be selected at the moment. */
    allIds: readonly string[];
    children: Snippet;
  }

  let { label, selection, allIds, children }: Props = $props();

  const amount = $derived(allIds.filter((id) => selection.has(id)).length);
</script>

<div class="row" role="group" aria-label={label}>
  <span role="status">{amount} selected</span>
  <button onclick={() => selection.choose(allIds)}>Select all shown</button>
  {@render children()}
  <button onclick={() => selection.stop()}>Cancel</button>
</div>

<style>
  .row {
    gap: 0.5rem;
    padding: 0.6rem 0.75rem;
    border-top: 1px solid var(--border);
    background: var(--raised);
  }

  span {
    margin-inline-end: auto;
  }
</style>
