<script lang="ts">
  import type { ReactionContent } from '#lib/shared/messages.ts';

  interface Props {
    reactions: readonly ReactionContent[];
    onchoose: (emoji: string) => void;
  }

  let { reactions, onchoose }: Props = $props();

  const groups = $derived([...Map.groupBy(reactions, ({ emoji }) => emoji)]);

  function namesOf(group: ReactionContent[]): string {
    return group.map(({ author }) => author?.name ?? 'You').join(', ');
  }
</script>

{#if groups.length > 0}
  <ul aria-label="Reactions">
    {#each groups as [emoji, group] (emoji)}
      <li>
        <button
          type="button"
          aria-pressed={group.some(({ author }) => !author)}
          title={namesOf(group)}
          onclick={() => onchoose(emoji)}
        >
          {emoji}
          {#if group.length > 1}<span>{group.length}</span>{/if}
          <span class="visually-hidden">{namesOf(group)}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  button {
    position: relative;
    display: flex;
    gap: 0.25rem;
    min-height: 1.75rem;
    padding: 0 0.5rem;
    border-color: var(--border);
    border-radius: 1rem;
    align-items: center;
    font-size: 0.875rem;
  }

  button[aria-pressed='true'] {
    border-color: var(--accent);
    background: var(--own);
  }
</style>
