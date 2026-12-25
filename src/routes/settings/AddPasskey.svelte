<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { addPasskey } from '#lib/client/account-changes.ts';
  import { ApiError } from '#lib/client/api.ts';
  import type { KeyPair } from '#lib/client/keys/key-pair.ts';
  import type { PasskeyPlace } from '#lib/client/keys/passkey.ts';
  import { confirmIdentity } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  let { keyPair }: { keyPair: KeyPair } = $props();

  const outcomes = {
    unlocks: 'Passkey added. It signs you in and unlocks your messages.',
    signsIn:
      'Passkey added, but it only signs you in. The place where you keep it cannot unlock messages.'
  };

  const task = new Task();
  let name = $state('');
  let status = $state('');
  let needsConfirmation = $state(false);

  async function add(place: PasskeyPlace) {
    status = '';
    try {
      const unlocks = await addPasskey(keyPair, { name, place });
      status = unlocks ? outcomes.unlocks : outcomes.signsIn;
      name = '';
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== 'recent_sign_in_required') throw error;
      needsConfirmation = true;
    }
    await refreshAll();
  }

  async function confirm() {
    await confirmIdentity();
    needsConfirmation = false;
    status = 'Confirmed. Now choose where to keep your new passkey.';
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const isElsewhere = event.submitter?.getAttribute('value') === 'elsewhere';
    void task.run(() => add(isElsewhere ? 'elsewhere' : 'this-device'));
  }
</script>

<p role="status">{status}</p>
{#if needsConfirmation}
  <p>
    <strong>First confirm that it is you,</strong> with a passkey that you already have. After that you
    can add the new one.
  </p>
  <div class="row">
    <button class="primary" disabled={task.isRunning} onclick={() => task.run(confirm)}>
      Confirm with an existing passkey
    </button>
    <button disabled={task.isRunning} onclick={() => (needsConfirmation = false)}>Cancel</button>
  </div>
{:else}
  <form class="stack" onsubmit={submit}>
    <label>
      Name for a new passkey
      <input placeholder="My phone" maxlength="40" required bind:value={name} />
    </label>
    <p class="muted">
      This device can use, for example, a fingerprint, your face or its password. If a password
      manager appears first, choose to use your device there. Not every password manager can keep a
      passkey that unlocks messages.
    </p>
    <div class="row">
      <button value="this-device" disabled={task.isRunning}>Add on this device</button>
      <button value="elsewhere" disabled={task.isRunning}>Add somewhere else</button>
    </div>
  </form>
{/if}
<FailureMessage message={task.failure} />
