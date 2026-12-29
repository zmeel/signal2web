<script lang="ts">
  import { resolve } from '$app/paths';
  import AppPage from '#lib/components/AppPage.svelte';
  import ActivityList from '#lib/components/ActivityList.svelte';
  import NotificationSettings from './NotificationSettings.svelte';
  import PasskeySettings from './PasskeySettings.svelte';
  import PinSettings from './PinSettings.svelte';
  import SessionSettings from './SessionSettings.svelte';
  import SignalSettings from './SignalSettings.svelte';
  import ThemeSettings from './ThemeSettings.svelte';
  import UnlockSettings from './UnlockSettings.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
</script>

<AppPage title="Settings">
  <SignalSettings />
  <section class="card stack" aria-labelledby="older-title">
    <h2 id="older-title">Older messages</h2>
    <p>Signal does not send your older messages here, but you can bring them in yourself.</p>
    <a href={resolve('/settings/import')}>Import an export from Signal</a>
  </section>
  <PasskeySettings passkeys={data.passkeys} />
  <UnlockSettings />
  <PinSettings userId={data.userId} pins={data.devicePins} />
  <NotificationSettings userId={data.userId} push={data.push} />
  <ThemeSettings />
  <SessionSettings sessions={data.sessions} currentId={data.currentSessionId} />
  <section class="card stack" aria-labelledby="activity-title">
    <h2 id="activity-title">Recent activity</h2>
    <p class="muted">Something you do not recognise? Sign out the other sessions above.</p>
    <ActivityList entries={data.activity} />
  </section>
</AppPage>
