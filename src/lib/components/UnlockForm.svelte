<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { findDeviceKey } from '#lib/client/device-pin.ts';
  import { deleteDeviceKey, type DeviceKey } from '#lib/client/keys/device-store.ts';
  import FailureMessage from './FailureMessage.svelte';
  import OtherUnlock from './OtherUnlock.svelte';
  import PinUnlock from './PinUnlock.svelte';

  /** Only the browser knows whether it has a PIN, so at first the page asks for nothing. */
  let isLooking = $state(true);
  let deviceKey = $state.raw<DeviceKey>();
  let reason = $state('');

  onMount(async () => {
    if (page.data.user) deviceKey = await findDeviceKey(page.data.user.id);
    isLooking = false;
  });

  function useOther() {
    deviceKey = undefined;
  }

  function forgetPin(why: string) {
    reason = why;
    deviceKey = undefined;
    // If this fails, the page only asks for the PIN once more.
    if (page.data.user) void deleteDeviceKey(page.data.user.id).catch(() => undefined);
  }
</script>

<section class="card stack" aria-labelledby="unlock-title">
  <h2 id="unlock-title">Your messages are locked</h2>
  <p>Only you can unlock them. They lock again when you close or reload this page.</p>
  {#if deviceKey}
    <PinUnlock {deviceKey} onother={useOther} ongone={forgetPin} />
  {:else if !isLooking}
    <FailureMessage message={reason} />
    <OtherUnlock />
    <p class="muted">On your own devices, you can set a short PIN for this in the settings.</p>
  {/if}
</section>
