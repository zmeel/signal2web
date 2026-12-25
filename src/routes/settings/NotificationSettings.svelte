<script lang="ts">
  import { onMount } from 'svelte';
  import {
    checkNotificationSupport,
    testNotifications,
    turnOffNotifications,
    turnOnNotifications,
    type NotificationSupport
  } from '#lib/client/notifications.ts';
  import { refreshAll } from '$app/navigation';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';

  let { userId, push }: { userId: string; push: { publicKey: string; isOn: boolean } } = $props();

  const obstacles: Record<Exclude<NotificationSupport, 'available'>, string> = {
    blocked: 'This browser blocks notifications from this site. Allow them in its settings.',
    'needs-home-screen':
      'First add this site to your Home Screen with the Share button, and open it from there.',
    unavailable: 'This browser cannot receive notifications.'
  };

  const task = new Task();
  let outcome = $state('');
  let support = $state<NotificationSupport>('available');

  onMount(() => {
    support = checkNotificationSupport();
  });

  const outcomes = {
    arrived:
      'The test arrived in this browser. If you did not see it, your computer or phone holds it ' +
      'back. Look at its notification settings for this browser, and at Do Not Disturb or Focus.',
    lost:
      'The test was sent, but did not arrive in this browser. Turn notifications off and on ' +
      'again. A VPN, firewall or ad blocker can also stop them.'
  };

  async function sendTest() {
    outcome = '';
    outcome = (await testNotifications()) ? outcomes.arrived : outcomes.lost;
  }

  async function change() {
    outcome = '';
    if (push.isOn) await turnOffNotifications();
    else await turnOnNotifications(userId, push.publicKey);
    support = checkNotificationSupport();
    await refreshAll();
  }
</script>

<section class="card stack" aria-labelledby="notifications-title">
  <h2 id="notifications-title">Notifications</h2>
  <p>
    Notifications in this browser are <strong>{push.isOn ? 'on' : 'off'}</strong>. They only say
    “New message”, never from whom or what it says.
  </p>
  <p class="muted">
    They travel through a service of the maker of your browser, such as Google, Mozilla, Apple or
    Microsoft. It can see when you get a message, and from which server. Signing out also stops
    them.
  </p>
  {#if support !== 'available' && !push.isOn}
    <p>{obstacles[support]}</p>
  {:else}
    <div class="row">
      <button disabled={task.isRunning} onclick={() => task.run(change)}>
        {push.isOn ? 'Turn off notifications' : 'Turn on notifications'}
      </button>
      {#if push.isOn}
        <button disabled={task.isRunning} onclick={() => task.run(sendTest)}>
          Send a test notification
        </button>
      {/if}
    </div>
  {/if}
  <p role="status">{outcome}</p>
  <FailureMessage message={task.failure} />
</section>
