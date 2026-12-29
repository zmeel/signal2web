<script lang="ts">
  import { setPin } from '#lib/client/device-pin.ts';
  import type { KeyPair } from '#lib/client/keys/key-pair.ts';
  import { isObviousPin, isPin, maximumPinLength, minimumPinLength } from '#lib/client/keys/pin.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  interface Props {
    userId: string;
    keyPair: KeyPair;
    onsaved: () => Promise<void>;
  }

  let { userId, keyPair, onsaved }: Props = $props();

  const task = new Task();
  let pin = $state('');
  let repeated = $state('');
  let problem = $state('');

  function findProblem(): string {
    if (!isPin(pin)) return `Use ${minimumPinLength} to ${maximumPinLength} digits.`;
    if (isObviousPin(pin)) return 'That PIN is too easy to guess. Choose another one.';
    return pin === repeated ? '' : 'The two PINs are different.';
  }

  async function save() {
    await setPin(userId, keyPair, pin);
    await onsaved();
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    problem = findProblem();
    if (!problem) void task.run(save);
  }
</script>

<form class="stack" onsubmit={submit}>
  <label>
    New PIN
    <input type="password" inputmode="numeric" autocomplete="off" required bind:value={pin} />
  </label>
  <label>
    Repeat the PIN
    <input type="password" inputmode="numeric" autocomplete="off" required bind:value={repeated} />
  </label>
  <FailureMessage message={problem || task.failure} />
  <button class="primary" disabled={task.isRunning}>Save PIN</button>
</form>
