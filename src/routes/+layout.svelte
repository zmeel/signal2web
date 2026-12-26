<script lang="ts">
  import '../app.css';
  import '../styles/field-guide.css';
  // Before the styles that build on it.
  import '../styles/glass.css';
  import '../styles/field-glass.css';
  import '../styles/home-computer.css';
  import '../styles/liquid-glass.css';
  import '../styles/square-corners.css';
  import '../styles/terminal.css';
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
