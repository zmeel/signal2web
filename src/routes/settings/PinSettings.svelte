<script lang="ts">
  import { onMount } from 'svelte';
  import { refreshAll } from '$app/navigation';
  import { formatMoment } from '#lib/client/dates.ts';
  import { findDeviceKey, removePin } from '#lib/client/device-pin.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { DevicePinSummary } from '#lib/server/accounts/device-pins.ts';
  import PinForm from './PinForm.svelte';

  let { userId, pins }: { userId: string; pins: DevicePinSummary[] } = $props();

  const task = new Task();
  let ownId = $state<string>();
  let isChoosing = $state(false);
  let confirmation = $state('');
  const hasPin = $derived(pins.some(({ id }) => id === ownId));

  async function refresh() {
    ownId = (await findDeviceKey(userId))?.id;
  }

  onMount(refresh);

  async function finish() {
    isChoosing = false;
    confirmation = 'PIN saved. Use it the next time you open this page on this device.';
    await Promise.all([refresh(), refreshAll()]);
  }

  async function remove(id: string) {
    confirmation = '';
    await removePin(userId, id);
    await refreshAll();
  }

  function choose() {
    confirmation = '';
    isChoosing = true;
  }
</script>

<section class="card stack" aria-labelledby="pin-title">
  <h2 id="pin-title">PIN on your own devices</h2>
  <p>
    A PIN unlocks your messages quickly, on this device only. After five wrong attempts in a row it
    stops working, and you unlock with your passkey, passphrase or recovery code.
  </p>
  {#if pins.length > 0}
    <ul class="rows">
      {#each pins as { id, device, lastUsedAt } (id)}
        <li>
          <span>
            {device}{id === ownId ? ' (this device)' : ''}<br />
            <span class="muted">PIN last used {formatMoment(lastUsedAt)}</span>
          </span>
          <button
            aria-label="Remove PIN: {device}"
            disabled={task.isRunning}
            onclick={() => task.run(() => remove(id))}
          >
            Remove PIN
          </button>
        </li>
      {/each}
    </ul>
  {/if}
  <FailureMessage message={task.failure} />
  <p role="status">{confirmation}</p>
  {#if !unlockedKey.current}
    <p class="muted">Unlock your messages on the Chats page to set a PIN.</p>
  {:else if isChoosing}
    <PinForm {userId} keyPair={unlockedKey.current} onsaved={finish} />
    <button onclick={() => (isChoosing = false)}>Cancel</button>
  {:else}
    <button onclick={choose}>{hasPin ? 'Change PIN' : 'Set a PIN for this device'}</button>
  {/if}
</section>
