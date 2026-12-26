<script lang="ts">
  import type { Snippet } from 'svelte';
  import { splitLinks } from '#lib/client/messages/safe-text.ts';

  interface Props {
    text: string;
    /** Comes behind the last line. */
    children?: Snippet;
  }

  let { text, children }: Props = $props();
</script>

<!-- The markup is on one line, because spaces inside would become visible. -->
<!-- prettier-ignore -->
<p class="message-text" dir="auto">{#each splitLinks(text) as part, index (index)}{#if part.link}<a href={part.link} target="_blank" rel="noopener noreferrer external">{part.text}</a>{:else}{part.text}{/if}{/each}{@render children?.()}</p>

<style>
  p {
    display: flow-root;
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }
</style>
