<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { beforeNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { count } from '#lib/client/count.ts';
  import { HistoryImporter, type ImportPlan } from '#lib/client/history-import/history-importer.ts';
  import { importApi } from '#lib/client/history-import/import-api.ts';
  import { ImportProgress } from '#lib/client/history-import/progress.svelte.ts';
  import type { KeyPair } from '#lib/client/keys/key-pair.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  interface Props {
    plan: ImportPlan;
    keyPair: KeyPair;
    onagain: () => void;
  }

  let { plan, keyPair, onagain }: Props = $props();

  const progress = new ImportProgress();
  const task = new Task();
  // Another import gets a new component, so these never have to change.
  const importer = (() => new HistoryImporter(plan, { keyPair, api: importApi, progress }))();
  const total = (() => plan.chosen.reduce((sum, { messages }) => sum + messages, 0))();
  let state = $state<'running' | 'stopped' | 'finished'>('running');

  onMount(() => void run());
  onDestroy(() => importer.stop());

  async function run() {
    const isFinished = await task.run(() => importer.run());
    state = isFinished && state === 'running' ? 'finished' : 'stopped';
  }

  function stop() {
    state = 'stopped';
    importer.stop();
  }

  function warn(event: BeforeUnloadEvent) {
    if (task.isRunning) event.preventDefault();
  }

  beforeNavigate(({ cancel, willUnload }) => {
    if (!task.isRunning || willUnload) return;
    if (!confirm('Leave this page? That stops the import.')) cancel();
  });
</script>

<svelte:window onbeforeunload={warn} />

<section class="card stack" aria-labelledby="run-title">
  <h2 id="run-title">
    {state === 'running'
      ? 'Importing'
      : state === 'finished'
        ? 'Import finished'
        : 'Import stopped'}
  </h2>
  <progress aria-labelledby="run-title" value={progress.done} max={total}></progress>
  <p>{progress.done} of {count(total, 'message')} checked, {progress.added} added</p>
  {#if progress.addedFiles > 0}
    <p>{count(progress.addedFiles, 'missing file')} added to messages that were here already</p>
  {/if}
  <div role="status" class="stack">
    {#if state === 'running'}
      <p>Keep this page open, and your computer awake. With many photos this can take hours.</p>
    {:else if state === 'finished'}
      <p>Your older messages are in your chats.</p>
      {#if progress.missingFiles > 0}
        <p>
          {count(progress.missingFiles, 'file')} could not be imported. The messages say why.
        </p>
      {/if}
      <p><strong>Now delete the export</strong>, on this computer and on your phone.</p>
    {:else}
      <p>What was added stays. Import the same export again to continue.</p>
    {/if}
  </div>
  <FailureMessage message={task.failure} />
  <div class="row">
    {#if state === 'running'}
      <button onclick={stop}>Stop</button>
    {:else}
      <button class="primary" onclick={() => goto(resolve('/'))}>Go to your chats</button>
      <button disabled={task.isRunning} onclick={onagain}>Import another export</button>
    {/if}
  </div>
</section>

<style>
  progress {
    width: 100%;
    accent-color: var(--accent);
  }
</style>
