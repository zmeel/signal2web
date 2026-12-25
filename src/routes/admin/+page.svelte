<script lang="ts">
  import ActivityList from '#lib/components/ActivityList.svelte';
  import AppPage from '#lib/components/AppPage.svelte';
  import InviteLink from './InviteLink.svelte';
  import InviteSettings from './InviteSettings.svelte';
  import UserSettings from './UserSettings.svelte';
  import type { PageProps } from './$types';

  let { data }: PageProps = $props();
  let link = $state('');
</script>

<AppPage title="Users">
  <p>You can manage accounts here, but not read other users’ messages.</p>
  <InviteLink {link} />
  <UserSettings users={data.users} onlink={(created) => (link = created)} />
  <InviteSettings invites={data.invites} onlink={(created) => (link = created)} />
  <section class="card stack" aria-labelledby="audit-title">
    <h2 id="audit-title">Audit log</h2>
    <p class="muted">Kept for 90 days. Never contains messages.</p>
    <ActivityList entries={data.activity} showSubject />
  </section>
</AppPage>
