<script lang="ts">
  import { onKey } from '#lib/client/on-key.ts';

  interface Props {
    current: string | undefined;
    onchoose: (emoji: string) => void;
    onclose: () => void;
  }

  let { current, onchoose, onclose }: Props = $props();

  const choices = [
    ['👍', 'Thumbs up'],
    ['❤️', 'Heart'],
    ['😂', 'Laughing'],
    ['😮', 'Surprised'],
    ['😢', 'Sad'],
    ['🙏', 'Thank you'],
    ['🎉', 'Celebration'],
    ['👎', 'Thumbs down']
  ] as const;

  function focusFirst(group: HTMLElement) {
    group.querySelector('button')?.focus();
  }

  function closeOnEscape(event: KeyboardEvent) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    onclose();
  }
</script>

<div
  role="group"
  aria-label="Choose a reaction"
  {@attach onKey(closeOnEscape)}
  {@attach focusFirst}
>
  {#each choices as [emoji, name] (emoji)}
    <button
      type="button"
      class="quiet"
      aria-label={name}
      aria-pressed={emoji === current}
      onclick={() => onchoose(emoji)}
    >
      {emoji}
    </button>
  {/each}
</div>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--raised);
  }

  button {
    width: 2.5rem;
    min-height: 2.5rem;
    padding: 0;
    font-size: 1.25rem;
  }

  button[aria-pressed='true'] {
    background: var(--own);
  }
</style>
