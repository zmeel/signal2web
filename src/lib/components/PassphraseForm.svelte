<script lang="ts">
  import { isStrongPassphrase, minimumPassphraseLength } from '#lib/client/keys/passphrase.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from './FailureMessage.svelte';

  interface Props {
    userName: string;
    submitLabel: string;
    onsubmit: (passphrase: string) => Promise<unknown>;
  }

  let { userName, submitLabel, onsubmit }: Props = $props();

  const id = $props.id();
  const task = new Task();
  let passphrase = $state('');
  let repeated = $state('');
  let problem = $state('');

  async function findProblem(): Promise<string> {
    if (passphrase !== repeated) return 'The two passphrases are not the same.';
    if (await isStrongPassphrase(passphrase, userName)) return '';
    return 'This passphrase is too easy to guess. Try four or more unrelated words.';
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    problem = await findProblem();
    if (!problem) await task.run(() => onsubmit(passphrase));
  }
</script>

<form class="stack" onsubmit={submit}>
  <label>
    Passphrase
    <input
      type="password"
      autocomplete="new-password"
      minlength={minimumPassphraseLength}
      aria-describedby="{id}-hint"
      required
      bind:value={passphrase}
    />
  </label>
  <p id="{id}-hint" class="muted">
    At least {minimumPassphraseLength} characters. It never leaves this browser, and nobody can reset
    it for you.
  </p>
  <label>
    Repeat the passphrase
    <input type="password" autocomplete="new-password" required bind:value={repeated} />
  </label>
  <FailureMessage message={problem || task.failure} />
  <button class="primary" disabled={task.isRunning}>{submitLabel}</button>
</form>
