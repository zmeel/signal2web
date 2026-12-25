<script lang="ts">
  import { onMount } from 'svelte';
  import { callApi } from '#lib/client/api.ts';
  import { withRecentSignIn } from '#lib/client/sign-in.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import LinkButton from '#lib/components/signal/LinkButton.svelte';
  import type { AccountStatus } from '#lib/shared/linking.ts';

  const task = new Task();
  let account = $state.raw<AccountStatus>();

  onMount(() => load());

  function load() {
    void task.run(async () => {
      account = await callApi<AccountStatus>('GET', '/api/signal/account');
    });
  }

  async function unlink() {
    await withRecentSignIn(() => callApi('DELETE', '/api/signal/account'));
    account = await callApi<AccountStatus>('GET', '/api/signal/account');
  }
</script>

<section class="card stack" aria-labelledby="signal-title">
  <h2 id="signal-title">Signal account</h2>
  <FailureMessage message={task.failure} />
  {#if account?.isDemoServer}
    <p>This is a demo server. It is not connected to Signal.</p>
  {:else if account?.isDemo}
    <p>You have demo chats. Remove them on the page with your chats to link Signal.</p>
  {:else if account?.isLinked}
    <p>
      Your Signal account is linked. Do new messages no longer arrive? Check on your phone, under
      Settings and Linked devices, whether Signal2Web is still there. If not, link it again. That
      ends the current link first. Your stored messages stay.
    </p>
    <div class="row">
      <LinkButton label="Link again" isPrimary={false} onlinked={load} />
      <ConfirmButton
        label="Unlink"
        question="Unlink your Signal account?"
        consequence="All chats, messages and attachments stored here are permanently deleted. Signal on your phone keeps everything. Afterwards, also remove Signal2Web on your phone under Settings, Linked devices."
        onconfirm={unlink}
      />
    </div>
  {:else if account}
    <p>No Signal account is linked.</p>
    <LinkButton label="Link Signal account" onlinked={load} />
  {/if}
</section>
