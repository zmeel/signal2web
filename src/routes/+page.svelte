<script lang="ts">
  import AppPage from '#lib/components/AppPage.svelte';
  import UnlockForm from '#lib/components/UnlockForm.svelte';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
</script>

<AppPage title="Chats">
  {#if unlockedKey.current}
    <p>Your messages are unlocked. Chats will appear here in a later version.</p>
  {:else}
    <UnlockForm />
  {/if}
</AppPage>
