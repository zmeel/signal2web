<script lang="ts">
  import '../app.css';
  import '../terminal.css';
  import { onMount } from 'svelte';
  import { clearNotifications, renewNotifications } from '#lib/client/notifications.ts';
  import type { LayoutProps } from './$types';

  let { children, data }: LayoutProps = $props();
  const userId = $derived(data.user?.id);

  // Nobody asked for either of these, so a failure is not worth a message.
  const ignore = () => undefined;

  $effect(() => {
    if (userId) void renewNotifications(userId).catch(ignore);
  });

  function clearWhenVisible() {
    if (document.visibilityState === 'visible') void clearNotifications().catch(ignore);
  }

  onMount(clearWhenVisible);
</script>

<svelte:document onvisibilitychange={clearWhenVisible} />

{@render children()}
