<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { callApi } from '#lib/client/api.ts';
  import { formatMoment } from '#lib/client/dates.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { SessionSummary } from '#lib/server/accounts/sessions.ts';

  let { sessions, currentId }: { sessions: SessionSummary[]; currentId: string } = $props();

  const task = new Task();
  const path = '/api/account/sessions';

  async function revoke(target: string) {
    await callApi('DELETE', target);
    await refreshAll();
  }
</script>

<section class="card stack" aria-labelledby="sessions-title">
  <h2 id="sessions-title">Where you are signed in</h2>
  <ul class="rows">
    {#each sessions as session (session.id)}
      <li>
        <span>
          {session.device}<br />
          <span class="muted">Last active {formatMoment(session.lastSeenAt)}</span>
        </span>
        {#if session.id === currentId}
          <span class="muted">This session</span>
        {:else}
          <button
            aria-label="Sign out: {session.device}"
            disabled={task.isRunning}
            onclick={() => task.run(() => revoke(`${path}/${session.id}`))}
          >
            Sign out
          </button>
        {/if}
      </li>
    {/each}
  </ul>
  <FailureMessage message={task.failure} />
  {#if sessions.length > 1}
    <button disabled={task.isRunning} onclick={() => task.run(() => revoke(path))}>
      Sign out all other sessions
    </button>
  {/if}
</section>
