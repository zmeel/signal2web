<script lang="ts">
  import { formatMoment } from '#lib/client/dates.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { ReceiptContent } from '#lib/shared/messages.ts';

  interface Props {
    load: (messageId: string) => Promise<readonly ReceiptContent[]>;
  }

  let { load }: Props = $props();

  const id = $props.id();
  const task = new Task();
  let dialog: HTMLDialogElement;
  let receipts = $state.raw<readonly ReceiptContent[]>([]);
  const groups = $derived([
    { name: 'Read', people: receipts.filter(({ isRead }) => isRead) },
    { name: 'Delivered', people: receipts.filter(({ isRead }) => !isRead) }
  ]);

  export function open(messageId: string): void {
    receipts = [];
    dialog.showModal();
    void task.run(async () => {
      receipts = await load(messageId);
    });
  }
</script>

<dialog bind:this={dialog} aria-labelledby="{id}-title">
  <div class="stack">
    <h2 id="{id}-title">Who got this message</h2>
    <FailureMessage message={task.failure} />
    {#if task.isRunning}<p role="status">Loading…</p>{/if}
    {#each groups as { name, people } (name)}
      {#if people.length > 0}
        <section aria-label={name}>
          <h3>{name}</h3>
          <ul>
            {#each people as { person, at } (person.address)}
              <li><bdi>{person.name}</bdi> <span class="muted">{formatMoment(at)}</span></li>
            {/each}
          </ul>
        </section>
      {/if}
    {/each}
    <p class="muted">
      Somebody who has turned off read receipts in Signal stays under “Delivered”, also after
      reading.
    </p>
    <button onclick={() => dialog.close()}>Close</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(26rem, 100vw - 2rem);
    padding: 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--text);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }

  section {
    width: 100%;
  }

  h3 {
    margin: 0;
    font-size: 1rem;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
    justify-content: space-between;
    padding-block: 0.3rem;
    overflow-wrap: anywhere;
  }
</style>
