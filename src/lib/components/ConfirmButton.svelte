<script lang="ts">
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from './FailureMessage.svelte';

  import Icon, { type IconName } from './chat/Icon.svelte';

  interface Props {
    /** Text on the button, both before and inside the dialog. */
    label: string;
    /** Tells screen reader users which item the button belongs to. */
    itemName?: string;
    /** Shown outside the dialog in place of the text, where space is short. */
    icon?: IconName;
    disabled?: boolean;
    question: string;
    consequence: string;
    onconfirm: () => Promise<unknown>;
  }

  let {
    label,
    itemName,
    icon,
    disabled = false,
    question,
    consequence,
    onconfirm
  }: Props = $props();

  const id = $props.id();
  const task = new Task();
  let dialog = $state<HTMLDialogElement | null>(null);

  async function confirm() {
    // The confirmed action may have removed this button, and the dialog with it.
    if (await task.run(onconfirm)) dialog?.close();
  }
</script>

<button
  class={{ danger: !icon, quiet: icon }}
  aria-label={itemName ? `${label}: ${itemName}` : icon ? label : undefined}
  title={icon ? label : undefined}
  {disabled}
  onclick={() => dialog?.showModal()}
>
  {#if icon}<Icon name={icon} />{:else}{label}{/if}
</button>

<dialog bind:this={dialog} aria-labelledby="{id}-question" aria-describedby="{id}-consequence">
  <div class="stack">
    <h2 id="{id}-question">{question}</h2>
    <p id="{id}-consequence">{consequence}</p>
    <FailureMessage message={task.failure} />
    <div class="row">
      <button onclick={() => dialog?.close()}>Cancel</button>
      <button class="danger" disabled={task.isRunning} onclick={confirm}>{label}</button>
    </div>
  </div>
</dialog>

<style>
  .quiet {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.75rem;
    padding: 0;
    color: var(--text-muted);
  }

  dialog {
    max-width: 28rem;
    padding: 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--text);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }
</style>
