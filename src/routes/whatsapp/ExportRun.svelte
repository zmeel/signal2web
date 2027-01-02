<script lang="ts">
  import { onMount } from 'svelte';
  import { beforeNavigate } from '$app/navigation';
  import { count } from '#lib/client/count.ts';
  import { stayAwake } from '#lib/client/stay-awake.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { ChatImporter, type ChosenExport } from '#lib/client/whatsapp/chat-importer.ts';
  import { whatsAppApi } from '#lib/client/whatsapp/whatsapp-api.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  interface Props {
    chosen: readonly ChosenExport[];
    publicKey: Uint8Array;
    onfinish: () => void;
  }

  let { chosen, publicKey, onfinish }: Props = $props();

  const task = new Task();
  // Other exports get a new component, so this never has to change.
  const total = (() => chosen.reduce((sum, { source }) => sum + source.messages.length, 0))();
  /** Messages of the chats that are complete, and of the one that it is busy with. */
  let before = $state(0);
  let current = $state(0);
  let added = $state(0);
  let missingFiles = $state(0);
  let phase = $state<'running' | 'stopped' | 'finished'>('running');
  let importer: ChatImporter | undefined;
  const titles = { running: 'Adding', stopped: 'Stopped', finished: 'Added' };

  onMount(() => {
    const letSleep = stayAwake();
    void task.run(run).then((isFinished) => {
      phase = isFinished && added === chosen.length ? 'finished' : 'stopped';
      letSleep();
    });
    return () => {
      stop();
      letSleep();
    };
  });

  async function run() {
    for (const one of chosen) {
      if (phase !== 'running') return;
      current = 0;
      const onprogress = (messages: number) => (current = messages);
      importer = new ChatImporter(one, { publicKey, api: whatsAppApi, onprogress });
      if (!(await importer.run())) return;
      before += one.source.messages.length;
      current = 0;
      added += 1;
      missingFiles += importer.missingFiles;
    }
  }

  function stop() {
    if (phase === 'running') phase = 'stopped';
    importer?.stop();
  }

  function warn(event: BeforeUnloadEvent) {
    if (task.isRunning) event.preventDefault();
  }

  beforeNavigate(({ cancel, willUnload }) => {
    if (!task.isRunning || willUnload) return;
    if (!confirm('Leave this page? The chat is not added then.')) cancel();
  });
</script>

<svelte:window onbeforeunload={warn} />

<section class="card stack" aria-labelledby="run-title">
  <h2 id="run-title">{titles[phase]}</h2>
  <progress aria-labelledby="run-title" value={before + current} max={total}></progress>
  <p>{before + current} of {count(total, 'message')}</p>
  <div role="status" class="stack">
    {#if phase === 'running'}
      <p>Keep this page open. With many photos this can take hours.</p>
    {:else if phase === 'finished'}
      {#if missingFiles > 0}
        <p>{count(missingFiles, 'file')} could not be added. The messages say why.</p>
      {/if}
      <p>
        <strong>Now delete the ZIP {chosen.length === 1 ? 'file' : 'files'}</strong>, on this device
        and everywhere else where you saved it.
      </p>
    {:else}
      <p>
        {#if added > 0}{count(added, 'chat')} added.{/if}
        A chat is only added when it is complete, and an earlier one stays until then.
      </p>
    {/if}
  </div>
  <FailureMessage message={task.failure} />
  {#if phase === 'running'}
    <button onclick={stop}>Stop</button>
  {:else}
    <button class="primary" disabled={task.isRunning} onclick={onfinish}>
      Go to your WhatsApp chats
    </button>
  {/if}
</section>

<style>
  progress {
    width: 100%;
    accent-color: var(--accent);
  }
</style>
