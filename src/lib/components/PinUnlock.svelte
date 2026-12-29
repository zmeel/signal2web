<script lang="ts">
  import { onMount } from 'svelte';
  import { isPinGone, unlockWithPin } from '#lib/client/device-pin.ts';
  import { describeFailure } from '#lib/client/error-messages.ts';
  import type { DeviceKey } from '#lib/client/keys/device-store.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from './FailureMessage.svelte';

  interface Props {
    deviceKey: DeviceKey;
    /** Asks for another way to unlock, just this time. */
    onother: () => void;
    /** The PIN will never work again. */
    ongone: (reason: string) => void;
  }

  let { deviceKey, onother, ongone }: Props = $props();

  const task = new Task();
  let pin = $state('');
  let field = $state<HTMLInputElement | null>(null);

  // Typing the PIN is the only reason to be here.
  onMount(() => field?.focus());

  async function tryPin() {
    try {
      await unlockWithPin(deviceKey, pin);
    } catch (error) {
      if (!isPinGone(error)) throw error;
      ongone(describeFailure(error));
    }
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (await task.run(tryPin)) return;
    pin = '';
    field?.focus();
  }
</script>

<form class="stack" onsubmit={submit}>
  <label>
    PIN for this device
    <input
      type="password"
      inputmode="numeric"
      autocomplete="off"
      required
      bind:value={pin}
      bind:this={field}
    />
  </label>
  <FailureMessage message={task.failure} />
  <div class="row">
    <button class="primary" disabled={task.isRunning}>Unlock</button>
    <button type="button" onclick={onother}>Unlock another way</button>
  </div>
</form>
