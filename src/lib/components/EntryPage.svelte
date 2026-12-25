<script lang="ts">
  import type { Snippet } from 'svelte';

  let { title, children }: { title: string; children: Snippet } = $props();
</script>

<svelte:head>
  <title>{title} · Signal2Web</title>
</svelte:head>

<main>
  <p class="brand">Signal2Web</p>
  <div class="card stack">
    <h1>{title}</h1>
    {@render children()}
  </div>
  <p class="muted">
    Unofficial client. Not affiliated with or endorsed by Signal Messenger or the Signal Foundation.
  </p>
</main>

<style>
  main {
    display: grid;
    gap: 1rem;
    max-width: 30rem;
    margin: 0 auto;
    padding: 12vh 1rem 2rem;
  }

  .brand {
    color: var(--accent);
    font-weight: 600;
  }
</style>
