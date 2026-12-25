<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import EntryPage from '#lib/components/EntryPage.svelte';
</script>

<EntryPage title={page.status === 404 ? 'Page not found' : 'Something went wrong'}>
  <p>{page.error?.message}</p>
  {#if page.error?.errorId}
    <p class="muted">Give your administrator this reference: {page.error.errorId}</p>
  {/if}
  <a href={resolve('/')}>Back to the start</a>
</EntryPage>
