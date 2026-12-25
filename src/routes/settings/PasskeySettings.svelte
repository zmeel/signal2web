<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { addPasskey } from '#lib/client/account-changes.ts';
  import { callApi } from '#lib/client/api.ts';
  import { formatMoment } from '#lib/client/dates.ts';
  import { withRecentSignIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { PasskeySummary } from '#lib/server/accounts/passkeys.ts';

  let { passkeys }: { passkeys: PasskeySummary[] } = $props();

  const task = new Task();
  let name = $state('');

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const keyPair = unlockedKey.current;
    if (keyPair) void task.run(() => add(keyPair));
  }

  async function add(keyPair: Parameters<typeof addPasskey>[0]) {
    await addPasskey(keyPair, name);
    name = '';
    await refreshAll();
  }

  async function remove(id: string) {
    await withRecentSignIn(() => callApi('DELETE', `/api/account/passkeys/${id}`));
    await refreshAll();
  }

  function describe({ lastUsedAt, unlocksHistory }: PasskeySummary): string {
    const use = lastUsedAt ? `Last used ${formatMoment(lastUsedAt)}` : 'Not used to sign in yet';
    return unlocksHistory ? use : `${use} · signs in only, does not unlock messages`;
  }
</script>

<section class="card stack" aria-labelledby="passkeys-title">
  <h2 id="passkeys-title">Passkeys</h2>
  <ul class="rows">
    {#each passkeys as passkey (passkey.id)}
      <li>
        <span>{passkey.name}<br /><span class="muted">{describe(passkey)}</span></span>
        <ConfirmButton
          label="Remove"
          itemName={passkey.name}
          question="Remove “{passkey.name}”?"
          consequence="You can no longer sign in with it, and sessions opened with it end now."
          onconfirm={() => remove(passkey.id)}
        />
      </li>
    {/each}
  </ul>
  {#if unlockedKey.current}
    <form class="stack" onsubmit={submit}>
      <label>
        Name for a new passkey
        <input placeholder="My phone" maxlength="40" required bind:value={name} />
      </label>
      <FailureMessage message={task.failure} />
      <button disabled={task.isRunning}>Add passkey</button>
    </form>
  {:else}
    <p class="muted">Unlock your messages on the Chats page to add a passkey.</p>
  {/if}
</section>
