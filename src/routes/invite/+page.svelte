<script lang="ts">
  import { onMount } from 'svelte';
  import EnrolmentSteps from '#lib/components/EnrolmentSteps.svelte';
  import EntryPage from '#lib/components/EntryPage.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import { callApi } from '#lib/client/api.ts';
  import { enrolmentFromInvite, type EnrolmentTarget } from '#lib/client/enrolment.ts';
  import { Task } from '#lib/client/task.svelte.ts';

  interface Invite {
    readonly kind: 'signup' | 'reset';
    readonly name: string;
  }

  const task = new Task();
  let token = '';
  let name = $state('');
  let invite = $state.raw<Invite>();
  let target = $state.raw<EnrolmentTarget>();

  async function openInvite() {
    token = location.hash.slice(1);
    invite = await callApi<Invite>('POST', '/api/auth/invite/inspect', { token });
    name = invite.name;
  }

  async function start() {
    const enrolment = await enrolmentFromInvite(token, name);
    // Reports a name that is taken now, instead of after all the other steps.
    await enrolment.requestOptions();
    target = enrolment;
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    return task.run(start);
  }

  onMount(() => void task.run(openInvite));
</script>

<EntryPage title="Set up your account">
  {#if target}
    <EnrolmentSteps {target} />
  {:else if invite}
    {#if invite.kind === 'reset'}
      <p>
        An administrator has reset your account, {invite.name}. Messages stored before the reset
        cannot be read any more.
      </p>
    {/if}
    <form class="stack" onsubmit={submit}>
      {#if invite.kind === 'signup'}
        <label>
          Your name
          <input autocomplete="nickname" maxlength="40" required bind:value={name} />
        </label>
        <p class="muted">Administrators can see this name. It is not shown to your contacts.</p>
      {/if}
      <button class="primary" disabled={task.isRunning}>Continue</button>
    </form>
  {/if}
  <FailureMessage message={task.failure} />
</EntryPage>
