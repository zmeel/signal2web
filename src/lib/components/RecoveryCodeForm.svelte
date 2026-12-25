<script lang="ts">
  import { createRecoveryCode } from '#lib/client/keys/recovery-code.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from './FailureMessage.svelte';

  let { onsaved }: { onsaved: (code: string) => Promise<unknown> } = $props();

  const task = new Task();
  const newCode = createRecoveryCode();
  let isSaved = $state(false);

  function submit(event: SubmitEvent, code: string) {
    event.preventDefault();
    return task.run(() => onsaved(code));
  }
</script>

<p>
  Write this recovery code down and keep it somewhere safe. If you lose your passkeys, it is the
  <strong>only</strong> way back to your messages. Nobody can look it up for you.
</p>

{#await newCode}
  <p class="muted">Creating your code…</p>
{:then code}
  <form class="stack" onsubmit={(event) => submit(event, code)}>
    <code data-testid="recovery-code">{code}</code>
    <label class="row">
      <input type="checkbox" required bind:checked={isSaved} />
      I have saved this code
    </label>
    <FailureMessage message={task.failure} />
    <button class="primary" disabled={task.isRunning}>Continue</button>
  </form>
{:catch}
  <FailureMessage message="This browser cannot create a code. Update it and try again." />
{/await}

<style>
  code {
    width: 100%;
    padding: 0.75rem;
    border: 1px dashed var(--control-border);
    border-radius: var(--radius);
    font-size: 1.125rem;
    overflow-wrap: anywhere;
    user-select: all;
  }
</style>
