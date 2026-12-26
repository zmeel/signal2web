<script lang="ts">
  import AppHeader from '#lib/components/AppHeader.svelte';
  import AppPage from '#lib/components/AppPage.svelte';
  import ChatWorkspace from '#lib/components/chat/ChatWorkspace.svelte';
  import UnlockForm from '#lib/components/UnlockForm.svelte';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
</script>

{#if unlockedKey.current}
  <div class="app">
    <AppHeader />
    <ChatWorkspace keyPair={unlockedKey.current} />
  </div>
{:else}
  <AppPage title="Chats">
    <UnlockForm />
  </AppPage>
{/if}

<style>
  .app {
    display: flex;
    flex-direction: column;
    height: 100dvh;
  }

  /* A phone needs all its height for the conversation, which has its own way back. */
  @media (max-width: 48rem) {
    .app:has(:global(.side.covered)) > :global(header) {
      display: none;
    }
  }
</style>
