<script lang="ts">
  import { onDestroy } from 'svelte';
  import { failureTexts, Linking } from '#lib/client/linking.svelte.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import { confirmationCodeLength } from '#lib/shared/linking.ts';
  import QrCode from './QrCode.svelte';

  interface Props {
    label: string;
    isPrimary?: boolean;
    onlinked: () => void;
  }

  let { label, isPrimary = true, onlinked }: Props = $props();

  const linking = new Linking(finish);
  const task = new Task();
  let dialog: HTMLDialogElement;
  let code = $state('');
  const status = $derived(linking.status);

  function open() {
    dialog.showModal();
    void start();
  }

  function start() {
    code = '';
    return task.run(() => linking.start());
  }

  function finish() {
    dialog.close();
    onlinked();
  }

  function confirm(event: SubmitEvent) {
    event.preventDefault();
    void task.run(() => linking.confirm(code.trim()));
  }

  onDestroy(() => linking.cancel());
</script>

<button class={{ primary: isPrimary }} onclick={open}>{label}</button>

<dialog bind:this={dialog} aria-labelledby="link-title" onclose={() => linking.cancel()}>
  <div class="stack">
    <h2 id="link-title">Link your Signal account</h2>
    <FailureMessage message={task.failure} />
    {#if status.state === 'waiting' && !linking.isExpired}
      <ol>
        <li>Open Signal on your phone.</li>
        <li>Go to Settings, then Linked devices, and choose to link a new device.</li>
        <li>Scan this code with your phone.</li>
      </ol>
      <QrCode text={status.uri} label="QR code to scan with Signal on your phone" />
      <p class="muted">
        Only scan codes that you asked for yourself. Older messages do not come along, even if your
        phone offers to transfer them.
      </p>
    {:else if status.state === 'confirming'}
      <form class="stack" onsubmit={confirm}>
        <p>
          Signal2Web sent a code to your own Signal account, in the chat Note to Self. Enter it to
          show that this account is yours.
        </p>
        <label>
          Code
          <input
            required
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength={confirmationCodeLength}
            bind:value={code}
          />
        </label>
        <button class="primary" disabled={task.isRunning}>Confirm</button>
      </form>
    {/if}
    <p role="status">
      {#if status.state === 'failed'}{failureTexts[status.reason]}
      {:else if linking.isExpired}The QR code has expired. Checking whether it was scanned…
      {:else if status.state === 'waiting'}Waiting for your phone…
      {:else if task.isRunning}Preparing…{/if}
    </p>
    <div class="row">
      <button type="button" onclick={() => dialog.close()}>Cancel</button>
      {#if status.state === 'failed' || (task.failure && status.state === 'idle')}
        <button class="primary" disabled={task.isRunning} onclick={start}>Try again</button>
      {/if}
    </div>
  </div>
</dialog>

<style>
  dialog {
    width: min(28rem, 100vw - 2rem);
    padding: 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--text);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }

  ol {
    margin: 0;
    padding-inline-start: 1.25rem;
  }

  p:empty {
    display: none;
  }
</style>
