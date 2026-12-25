<script lang="ts">
  import { describeEvent } from '#lib/client/audit-descriptions.ts';
  import { formatMoment } from '#lib/client/dates.ts';
  import type { AuditEntry } from '#lib/server/accounts/audit-log.ts';

  let { entries, showSubject = false }: { entries: AuditEntry[]; showSubject?: boolean } = $props();

  function describePeople({ actorName, subjectName }: AuditEntry): string {
    const people = [actorName && `by ${actorName}`, subjectName && `for ${subjectName}`];
    return people.filter(Boolean).join(', ');
  }
</script>

<ul class="rows">
  {#each entries as entry (entry.id)}
    <li>
      <span>
        {describeEvent(entry.event)}
        {#if showSubject}<span class="muted">{describePeople(entry)}</span>{/if}
      </span>
      <span class="muted">
        {formatMoment(entry.happenedAt)} · {entry.clientAddress ?? 'server'}
      </span>
    </li>
  {:else}
    <li class="muted">Nothing yet.</li>
  {/each}
</ul>
