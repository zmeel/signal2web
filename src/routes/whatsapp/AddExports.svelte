<script lang="ts">
  import { ChatExport, ExportError, type ExportProblem } from '#lib/client/whatsapp/chat-export.ts';
  import type { ChosenExport } from '#lib/client/whatsapp/chat-importer.ts';
  import { startChoice, toChosen, type Choice } from '#lib/client/whatsapp/choices.ts';
  import type { StoredChat } from '#lib/client/whatsapp/stored-chat.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import ExportChoice from './ExportChoice.svelte';

  interface Props {
    stored: readonly StoredChat[];
    onchoose: (chosen: ChosenExport[]) => void;
  }

  let { stored, onchoose }: Props = $props();

  const problems: Record<ExportProblem, string> = {
    not_an_export: 'is not an export from WhatsApp. Choose the ZIP file that WhatsApp made.',
    damaged: 'is damaged or incomplete. Export the chat again.',
    no_messages: 'contains no messages in a form that Signal2Web knows.',
    text_too_large: 'contains more text than your browser can handle.'
  };

  const task = new Task();
  let choices = $state<Choice[]>([]);
  let refused = $state.raw<readonly string[]>([]);

  async function open(file: File): Promise<Choice | undefined> {
    try {
      return startChoice(await ChatExport.open(file), stored);
    } catch (error) {
      if (!(error instanceof ExportError)) throw error;
      refused = [...refused, `“${file.name}” ${problems[error.problem]}`];
      return undefined;
    }
  }

  async function read(files: readonly File[]) {
    refused = [];
    const opened: Choice[] = [];
    for (const file of files) {
      const choice = await open(file);
      if (choice) opened.push(choice);
    }
    choices = opened;
  }

  async function choose({ currentTarget }: Event & { currentTarget: HTMLInputElement }) {
    const files = [...(currentTarget.files ?? [])];
    if (files.length > 0) await task.run(() => read(files));
    // Otherwise choosing the same file again would do nothing.
    currentTarget.value = '';
  }

  function finish(event: SubmitEvent) {
    event.preventDefault();
    onchoose(choices.map((choice) => toChosen(choice, stored)));
  }
</script>

{#if choices.length > 0}
  <form class="card stack" aria-labelledby="choices-title" onsubmit={finish}>
    <h2 id="choices-title">Check what you add</h2>
    {#each choices as choice (choice.source)}
      <ExportChoice {choice} {stored} />
    {/each}
    <div class="row">
      <button type="submit" class="primary">Add {choices.length === 1 ? 'chat' : 'chats'}</button>
      <button type="button" onclick={() => (choices = [])}>Cancel</button>
    </div>
  </form>
{:else}
  <section class="card stack" aria-labelledby="add-title">
    <h2 id="add-title">Add a chat</h2>
    <ol>
      <li>
        On your phone, open the chat in WhatsApp, tap the name at the top, and scroll down to
        <strong>Export chat</strong> (in Dutch: <strong lang="nl">Exporteer chat</strong>).
      </li>
      <li>
        With photos and files, the export is much larger, and it can contain fewer old messages.
      </li>
      <li>Save the ZIP file, for example in <strong>Files</strong>, and choose it here.</li>
    </ol>
    <label class="stack">
      ZIP files from WhatsApp
      <input
        type="file"
        multiple
        accept=".zip,.txt,application/zip,text/plain"
        disabled={task.isRunning}
        onchange={choose}
      />
    </label>
    <p class="muted">
      Your browser reads the export and encrypts it before it goes to the server. Until you delete
      the ZIP file, everybody who can open that can read the chat.
    </p>
  </section>
{/if}
<div role="alert" class="stack">
  {#each refused as problem (problem)}<p class="problem">{problem}</p>{/each}
</div>
<FailureMessage message={task.failure} />

<style>
  ol {
    display: grid;
    gap: 0.35rem;
    margin: 0;
    padding-inline-start: 1.5rem;
  }

  label {
    gap: 0.35rem;
  }

  .problem {
    color: var(--danger);
    overflow-wrap: anywhere;
  }
</style>
