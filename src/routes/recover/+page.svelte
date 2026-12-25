<script lang="ts">
  import { resolve } from '$app/paths';
  import EnrolmentSteps from '#lib/components/EnrolmentSteps.svelte';
  import EntryPage from '#lib/components/EntryPage.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import { enrolmentFromRecoveryCode, type EnrolmentTarget } from '#lib/client/enrolment.ts';
  import { Task } from '#lib/client/task.svelte.ts';

  const task = new Task();
  let code = $state('');
  let target = $state.raw<EnrolmentTarget>();

  async function start() {
    target = await enrolmentFromRecoveryCode(code);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    return task.run(start);
  }
</script>

<EntryPage title="Recover your account">
  {#if target}
    <p>Code accepted. You will now get a new recovery code and a new passkey.</p>
    <EnrolmentSteps {target} />
  {:else}
    <p>
      This removes all your existing passkeys and signs you out everywhere. Your messages stay
      available.
    </p>
    <form class="stack" onsubmit={submit}>
      <label>
        Recovery code
        <input
          autocomplete="off"
          autocapitalize="characters"
          spellcheck="false"
          required
          bind:value={code}
        />
      </label>
      <FailureMessage message={task.failure} />
      <button class="primary" disabled={task.isRunning}>Continue</button>
    </form>
    <p class="muted">
      No recovery code either? An administrator can reset your account, but your stored messages
      will be lost. <a href={resolve('/login')}>Back to sign in</a>
    </p>
  {/if}
</EntryPage>
