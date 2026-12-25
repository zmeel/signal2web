<script lang="ts">
  import { confirmIdentity, withRecentSignIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { unlockWithPassphrase, unlockWithRecoveryCode } from '#lib/client/unlock.ts';
  import { normaliseRecoveryCode } from '#lib/client/keys/recovery-code.ts';
  import FailureMessage from './FailureMessage.svelte';

  const task = new Task();
  let secret = $state('');
  let hint = $state('');

  async function useSecret() {
    // A complete recovery code cannot be mistaken for anything else, so one field is enough.
    if (normaliseRecoveryCode(secret)) await unlockWithRecoveryCode(secret);
    else await withRecentSignIn(() => unlockWithPassphrase(secret));
  }

  async function usePasskey() {
    hint = '';
    if (await confirmIdentity()) return;
    hint = 'This passkey cannot unlock messages. Use your passphrase or recovery code.';
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    hint = '';
    return task.run(useSecret);
  }
</script>

<section class="card stack" aria-labelledby="unlock-title">
  <h2 id="unlock-title">Your messages are locked</h2>
  <p>Only you can unlock them. They lock again when you close or reload this page.</p>
  <button class="primary" disabled={task.isRunning} onclick={() => task.run(usePasskey)}>
    Unlock with passkey
  </button>
  <form class="stack" onsubmit={submit}>
    <label>
      Or enter your passphrase or recovery code
      <input type="password" autocomplete="current-password" required bind:value={secret} />
    </label>
    <button disabled={task.isRunning}>Unlock</button>
  </form>
  <FailureMessage message={hint || task.failure} />
</section>
