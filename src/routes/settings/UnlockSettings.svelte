<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import { changePassphrase, replaceRecoveryCode } from '#lib/client/account-changes.ts';
  import type { KeyPair } from '#lib/client/keys/key-pair.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import PassphraseForm from '#lib/components/PassphraseForm.svelte';
  import RecoveryCodeForm from '#lib/components/RecoveryCodeForm.svelte';

  let open = $state<'passphrase' | 'recovery'>();
  let confirmation = $state('');

  async function finish(change: (keyPair: KeyPair) => Promise<void>, message: string) {
    if (!unlockedKey.current) return;
    await change(unlockedKey.current);
    open = undefined;
    confirmation = message;
    await refreshAll();
  }

  function show(form: typeof open) {
    confirmation = '';
    open = form;
  }
</script>

<section class="card stack" aria-labelledby="unlock-settings-title">
  <h2 id="unlock-settings-title">Unlocking your messages</h2>
  <p role="status">{confirmation}</p>
  {#if !unlockedKey.current}
    <p class="muted">Unlock your messages on the Chats page to change these settings.</p>
  {:else if open === 'passphrase'}
    <p>A passphrase unlocks your messages on devices where your passkey cannot.</p>
    <PassphraseForm
      userName={page.data.user?.name ?? ''}
      submitLabel="Save passphrase"
      onsubmit={(value) => finish((keys) => changePassphrase(keys, value), 'Passphrase saved.')}
    />
  {:else if open === 'recovery'}
    <p>Your old recovery code keeps working until you continue.</p>
    <RecoveryCodeForm
      onsaved={(code) =>
        finish((keys) => replaceRecoveryCode(keys, code), 'Recovery code replaced.')}
    />
  {:else}
    <div class="row">
      <button onclick={() => show('passphrase')}>Set or change passphrase</button>
      <button onclick={() => show('recovery')}>Replace recovery code</button>
    </div>
  {/if}
  {#if open}<button onclick={() => show(undefined)}>Cancel</button>{/if}
</section>
