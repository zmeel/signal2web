<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { callApi } from '#lib/client/api.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import FailureMessage from './FailureMessage.svelte';

  const task = new Task();
  const user = $derived(page.data.user);

  async function signOut() {
    await callApi('POST', '/api/account/logout');
    unlockedKey.current = undefined;
    await goto(resolve('/login'), { refreshAll: true });
  }
</script>

<header>
  <nav aria-label="Main" class="row">
    <a href={resolve('/')} aria-current={page.route.id === '/' ? 'page' : undefined}>Chats</a>
    <a
      href={resolve('/whatsapp')}
      aria-current={page.route.id === '/whatsapp' ? 'page' : undefined}
    >
      WhatsApp
    </a>
    <a
      href={resolve('/settings')}
      aria-current={page.route.id === '/settings' ? 'page' : undefined}
    >
      Settings
    </a>
    {#if user?.isAdmin}<a
        href={resolve('/admin')}
        aria-current={page.route.id === '/admin' ? 'page' : undefined}
      >
        Users
      </a>{/if}
  </nav>
  <div class="row">
    <span class="muted name">{user?.name}</span>
    <FailureMessage message={task.failure} />
    <button class="quiet" disabled={task.isRunning} onclick={() => task.run(signOut)}>
      Sign out
    </button>
  </div>
</header>

<style>
  header {
    display: flex;
    gap: 0.25rem 1rem;
    align-items: center;
    justify-content: space-between;
    padding: 0.25rem 0.75rem;
    border-bottom: 1px solid var(--border);
    background: var(--raised);
  }

  .row {
    gap: 0.25rem;
  }

  nav a {
    padding: 0.5rem;
    border-radius: var(--radius);
    text-decoration: none;
  }

  nav a:hover,
  nav a[aria-current] {
    text-decoration: underline;
    text-underline-offset: 0.3em;
  }

  @media (max-width: 40rem) {
    header {
      gap: 0.25rem;
      padding-inline: 0.5rem;
      font-size: 0.9375rem;
    }

    nav a {
      padding-inline: 0.3rem;
    }

    button {
      padding-inline: 0.4rem;
      white-space: nowrap;
    }

    .name {
      display: none;
    }
  }
</style>
