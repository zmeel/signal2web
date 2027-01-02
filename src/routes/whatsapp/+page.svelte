<script lang="ts">
  import { untrack } from 'svelte';
  import { goto, pushState } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { ApiError } from '#lib/client/api.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import type { ChosenExport } from '#lib/client/whatsapp/chat-importer.ts';
  import { openStoredChat, type StoredChat } from '#lib/client/whatsapp/stored-chat.ts';
  import { whatsAppApi } from '#lib/client/whatsapp/whatsapp-api.ts';
  import AppHeader from '#lib/components/AppHeader.svelte';
  import AppPage from '#lib/components/AppPage.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import UnlockForm from '#lib/components/UnlockForm.svelte';
  import AddExports from './AddExports.svelte';
  import ExportRun from './ExportRun.svelte';
  import StoredChats from './StoredChats.svelte';
  import StoredChatView from './StoredChatView.svelte';

  const task = new Task();
  let chats = $state.raw<readonly StoredChat[]>();
  /** Where the keyboard goes after coming back. */
  let lastOpened = $state<string>();
  let chosen = $state.raw<readonly ChosenExport[]>();
  const keyPair = $derived(unlockedKey.current);
  const opened = $derived(chats?.find(({ chatId }) => chatId === page.state.whatsAppChatId));

  $effect(() => {
    if (keyPair) untrack(() => void task.run(load));
  });

  async function load() {
    if (!keyPair) return;
    try {
      const sealed = await whatsAppApi.list();
      const all = await Promise.all(sealed.map((chat) => openStoredChat(chat, keyPair)));
      chats = all.toSorted((a, b) => b.until - a.until);
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'sign_in_required') throw error;
      unlockedKey.current = undefined;
      await goto(resolve('/login'), { refreshAll: true });
    }
  }

  function open(whatsAppChatId: string) {
    lastOpened = whatsAppChatId;
    pushState('', { whatsAppChatId });
  }

  async function finish() {
    chosen = undefined;
    await task.run(load);
  }
</script>

{#if keyPair && opened}
  <div class="app">
    <AppHeader />
    {#key opened.chatId}
      <StoredChatView chat={opened} onback={() => history.back()} />
    {/key}
  </div>
{:else}
  <AppPage title="WhatsApp chats">
    <FailureMessage message={task.failure} />
    {#if !keyPair}
      <UnlockForm />
    {:else if chosen}
      <ExportRun {chosen} publicKey={keyPair.publicKey} onfinish={finish} />
    {:else if chats}
      <StoredChats {chats} {lastOpened} onopen={open} ondelete={load} />
      <AddExports stored={chats} onchoose={(exports) => (chosen = exports)} />
    {:else if task.isRunning}
      <p role="status">Loading…</p>
    {/if}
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
    .app > :global(header) {
      display: none;
    }
  }
</style>
