<script lang="ts">
  import { loadContacts } from '#lib/client/history-import/contacts.ts';
  import {
    surveyExport,
    type Contact,
    type Overview
  } from '#lib/client/history-import/overview.ts';
  import {
    ExportError,
    SignalExport,
    type ExportProblem
  } from '#lib/client/history-import/signal-export.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  export interface OpenedExport {
    readonly source: SignalExport;
    readonly overview: Overview;
    readonly contacts: readonly Contact[];
  }

  let { onopen }: { onopen: (opened: OpenedExport) => void } = $props();

  const problems: Record<ExportProblem, string> = {
    not_an_export:
      'This is not an export from Signal. Choose the folder whose name starts with “signal-export”.',
    several_exports: 'This folder contains several exports. Choose one of them.',
    newer_version: 'This export was made by a newer version of Signal than Signal2Web knows.'
  };

  const task = new Task();
  let problem = $state('');

  async function read(files: readonly File[]) {
    try {
      const source = await SignalExport.open(files);
      const contacts = await loadContacts();
      onopen({ source, contacts, overview: await surveyExport(source, contacts) });
    } catch (error) {
      if (!(error instanceof ExportError)) throw error;
      problem = problems[error.problem];
    }
  }

  async function choose({ currentTarget }: Event & { currentTarget: HTMLInputElement }) {
    const files = [...(currentTarget.files ?? [])];
    problem = '';
    if (files.length > 0) await task.run(() => read(files));
    // Otherwise choosing the same folder again would do nothing.
    currentTarget.value = '';
  }
</script>

<section class="card stack" aria-labelledby="export-title">
  <h2 id="export-title">1. Export your chats from Signal</h2>
  <ol>
    <li>
      In Signal, open <strong>Settings</strong>, <strong>Chats</strong> and
      <strong>Export chat history</strong>. Your phone usually has the longest history.
    </li>
    <li>
      Include media if you want your photos and files. Did you leave them out before? Import a new
      export with media, and they are added to your messages.
    </li>
    <li>If you exported on your phone, copy the whole folder to this computer.</li>
  </ol>
  <p>
    <strong>The export is not encrypted.</strong> Anyone who gets the folder can read everything, so delete
    it everywhere as soon as you are done.
  </p>
</section>

<section class="card stack" aria-labelledby="choose-title">
  <h2 id="choose-title">2. Choose the export</h2>
  <p id="choose-explanation">
    Your browser may ask whether to upload the files. It reads them on this computer, and encrypts
    every message and file with your key before anything goes to the server.
  </p>
  <label>
    Folder with the export
    <input
      type="file"
      webkitdirectory
      disabled={task.isRunning}
      aria-describedby="choose-explanation"
      onchange={choose}
    />
  </label>
  <p role="status">
    {#if task.isRunning}Reading the export. This can take a few minutes…{/if}
  </p>
  <FailureMessage message={problem || task.failure} />
</section>

<style>
  ol {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding-inline-start: 1.25rem;
  }

  p:empty {
    display: none;
  }
</style>
