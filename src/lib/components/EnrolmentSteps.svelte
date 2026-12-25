<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { submitEnrolment, type EnrolmentTarget } from '#lib/client/enrolment.ts';
  import { createPasskey, type NewPasskey } from '#lib/client/keys/passkey.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import FailureMessage from './FailureMessage.svelte';
  import PassphraseForm from './PassphraseForm.svelte';
  import RecoveryCodeForm from './RecoveryCodeForm.svelte';

  let { target }: { target: EnrolmentTarget } = $props();

  const task = new Task();
  let recoveryCode = $state('');
  let passkey = $state.raw<NewPasskey>();

  async function saveCode(code: string) {
    recoveryCode = code;
  }

  async function addPasskey() {
    const created = await createPasskey(await target.requestOptions());
    if (created.secret) await finish(created);
    // Without a secret from the passkey, a passphrase has to do the unlocking.
    else passkey = created;
  }

  async function finishWithPassphrase(passphrase: string) {
    if (passkey) await finish(passkey, passphrase);
  }

  async function finish(created: NewPasskey, passphrase?: string) {
    await submitEnrolment(target, { passkey: created, recoveryCode, passphrase });
    unlockedKey.current = target.keyPair;
    await goto(resolve('/'), { refreshAll: true });
  }
</script>

{#if !recoveryCode}
  <h2>Step 1: save your recovery code</h2>
  <RecoveryCodeForm onsaved={saveCode} />
{:else if !passkey}
  <h2>Step 2: create a passkey</h2>
  <p>
    You will sign in with a passkey: your fingerprint, face, device PIN or a security key. There is
    no password to remember.
  </p>
  <FailureMessage message={task.failure} />
  <button class="primary" disabled={task.isRunning} onclick={() => task.run(addPasskey)}>
    Create passkey
  </button>
{:else}
  <h2>Step 3: choose a passphrase</h2>
  <p>
    Your passkey can sign you in, but this device cannot use it to unlock your messages. Choose a
    passphrase for that.
  </p>
  <PassphraseForm userName={target.userName} submitLabel="Finish" onsubmit={finishWithPassphrase} />
{/if}
