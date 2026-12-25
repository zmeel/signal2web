<script lang="ts">
  import type { ChosenChat } from '#lib/client/history-import/history-importer.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import AppPage from '#lib/components/AppPage.svelte';
  import UnlockForm from '#lib/components/UnlockForm.svelte';
  import ChatChooser from './ChatChooser.svelte';
  import ExportChooser, { type OpenedExport } from './ExportChooser.svelte';
  import ImportRun from './ImportRun.svelte';

  let opened = $state.raw<OpenedExport>();
  let chosen = $state.raw<readonly ChosenChat[]>();

  function restart() {
    opened = undefined;
    chosen = undefined;
  }
</script>

<AppPage title="Import older messages">
  {#if !unlockedKey.current}
    <UnlockForm />
  {:else if !opened}
    <ExportChooser onopen={(result) => (opened = result)} />
  {:else if !chosen}
    <ChatChooser {opened} onchoose={(chats) => (chosen = chats)} oncancel={restart} />
  {:else}
    <ImportRun
      plan={{ source: opened.source, overview: opened.overview, chosen }}
      publicKey={unlockedKey.current.publicKey}
      onagain={restart}
    />
  {/if}
</AppPage>
