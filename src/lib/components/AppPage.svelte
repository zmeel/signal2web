<script lang="ts">
  import type { Snippet } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { callApi } from '#lib/client/api.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import FailureMessage from './FailureMessage.svelte';

  let { title, children }: { title: string; children: Snippet } = $props();

  const task = new Task();
  const user = $derived(page.data.user);

  async function signOut() {
    await callApi('POST', '/api/account/logout');
    unlockedKey.current = undefined;
    await goto(resolve('/login'), { refreshAll: true });
  }
</script>

<svelte:head>
  <title>{title} · Signal2Web</title>
</svelte:head>

<header>
  <nav aria-label="Main" class="row">
    <a href={resolve('/')}>Chats</a>
    <a href={resolve('/settings')}>Settings</a>
    {#if user?.isAdmin}<a href={resolve('/admin')}>Users</a>{/if}
  </nav>
  <div class="row">
    <span class="muted">{user?.name}</span>
    <button disabled={task.isRunning} onclick={() => task.run(signOut)}>Sign out</button>
  </div>
</header>

<main class="stack">
  <FailureMessage message={task.failure} />
  <h1>{title}</h1>
  {@render children()}
</main>

<style>
  header {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    align-items: center;
    justify-content: space-between;
    padding: 0.5rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--raised);
  }

  nav a {
    padding: 0.5rem;
  }

  main {
    max-width: 48rem;
    margin: 0 auto;
    padding: 1.5rem 1rem 3rem;
  }
</style>
