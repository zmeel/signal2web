<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import EntryPage from '#lib/components/EntryPage.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import { signIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';

  const task = new Task();

  async function enter() {
    await signIn();
    await goto(resolve('/'), { refreshAll: true });
  }
</script>

<EntryPage title="Sign in">
  <button class="primary" disabled={task.isRunning} onclick={() => task.run(enter)}>
    Sign in with passkey
  </button>
  <FailureMessage message={task.failure} />
  <p class="muted">
    Lost your passkey? <a href={resolve('/recover')}>Use your recovery code</a>
  </p>
</EntryPage>
