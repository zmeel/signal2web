<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import { page } from '$app/state';
  import { callApi } from '#lib/client/api.ts';
  import { withRecentSignIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { User } from '#lib/server/accounts/users.ts';

  let { users, onlink }: { users: User[]; onlink: (link: string) => void } = $props();

  const task = new Task();

  function pathOf({ id }: User): string {
    return `/api/admin/users/${id}`;
  }

  async function change(action: () => Promise<unknown>) {
    await withRecentSignIn(action);
    await refreshAll();
  }

  async function reset(user: User) {
    await change(async () => {
      const { link } = await callApi<{ link: string }>('POST', `${pathOf(user)}/reset`);
      onlink(link);
    });
  }

  function toggle(user: User) {
    return change(() => callApi('PATCH', pathOf(user), { isDisabled: !user.isDisabled }));
  }

  function describe({ isAdmin, isDisabled, isEnrolled }: User): string {
    const role = isAdmin ? 'Administrator' : 'User';
    if (isDisabled) return `${role} · disabled`;
    return isEnrolled ? role : `${role} · waiting for setup`;
  }
</script>

<section class="card stack" aria-labelledby="users-title">
  <h2 id="users-title">Accounts</h2>
  <ul class="rows">
    {#each users as user (user.id)}
      <li>
        <span>{user.name}<br /><span class="muted">{describe(user)}</span></span>
        {#if user.id !== page.data.user?.id}
          <div class="row">
            <button
              aria-label="{user.isDisabled ? 'Enable' : 'Disable'}: {user.name}"
              disabled={task.isRunning}
              onclick={() => task.run(() => toggle(user))}
            >
              {user.isDisabled ? 'Enable' : 'Disable'}
            </button>
            <ConfirmButton
              label="Reset"
              itemName={user.name}
              question="Reset {user.name}?"
              consequence="Only do this if they lost both their passkeys and recovery code. Their messages stored here are permanently deleted."
              onconfirm={() => reset(user)}
            />
            <ConfirmButton
              label="Delete"
              itemName={user.name}
              question="Delete {user.name}?"
              consequence="The account and everything stored for it here are permanently deleted. Their Signal account itself is not affected."
              onconfirm={() => change(() => callApi('DELETE', pathOf(user)))}
            />
          </div>
        {/if}
      </li>
    {/each}
  </ul>
  <FailureMessage message={task.failure} />
</section>
