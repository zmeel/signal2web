<script lang="ts">
  import AppPage from '#lib/components/AppPage.svelte';
  import UnlockForm from '#lib/components/UnlockForm.svelte';
  import ChatView from './ChatView.svelte';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
</script>

<AppPage title="Chats">
  {#if unlockedKey.current}
    <p class="muted">Your messages are unlocked.</p>
    <ChatView keyPair={unlockedKey.current} />
  {:else}
    <UnlockForm />
  {/if}
</AppPage>
