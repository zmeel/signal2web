<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { callApi } from '#lib/client/api.ts';
  import { formatMoment } from '#lib/client/dates.ts';
  import { withRecentSignIn } from '#lib/client/sign-in.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';
  import type { PasskeySummary } from '#lib/server/accounts/passkeys.ts';
  import AddPasskey from './AddPasskey.svelte';

  let { passkeys }: { passkeys: PasskeySummary[] } = $props();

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
    <AddPasskey keyPair={unlockedKey.current} />
  {:else}
    <p class="muted">Unlock your messages on the Chats page to add a passkey.</p>
  {/if}
</section>
