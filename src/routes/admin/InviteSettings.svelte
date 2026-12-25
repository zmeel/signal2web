<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { callApi } from '#lib/client/api.ts';
  import { formatMoment } from '#lib/client/dates.ts';
  import { withRecentSignIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { PageData } from './$types';

  interface Props {
    invites: PageData['invites'];
    onlink: (link: string) => void;
  }

  let { invites, onlink }: Props = $props();

  const task = new Task();
  const path = '/api/admin/invites';
  let isAdmin = $state(false);

  async function invite() {
    const { link } = await withRecentSignIn(() =>
      callApi<{ link: string }>('POST', path, { isAdmin })
    );
    onlink(link);
    isAdmin = false;
    await refreshAll();
  }

  async function revoke(id: string) {
    await withRecentSignIn(() => callApi('DELETE', `${path}/${id}`));
    await refreshAll();
  }

  function describe({ userName, isAdmin }: Props['invites'][number]): string {
    if (userName) return `${userName}, to set up again`;
    return isAdmin ? 'New administrator' : 'New user';
  }
</script>

<section class="card stack" aria-labelledby="invites-title">
  <h2 id="invites-title">Open invites</h2>
  <ul class="rows">
    {#each invites as invite (invite.id)}
      <li>
        <span>
          {describe(invite)}<br />
          <span class="muted">Expires {formatMoment(invite.expiresAt)}</span>
        </span>
        <button
          aria-label="Revoke: {describe(invite)}"
          disabled={task.isRunning}
          onclick={() => task.run(() => revoke(invite.id))}
        >
          Revoke
        </button>
      </li>
    {:else}
      <li class="muted">No open invites.</li>
    {/each}
  </ul>
  <label class="row">
    <input type="checkbox" bind:checked={isAdmin} />
    Make the new user an administrator
  </label>
  <FailureMessage message={task.failure} />
  <button class="primary" disabled={task.isRunning} onclick={() => task.run(invite)}>
    Create invite
  </button>
</section>
