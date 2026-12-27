<script lang="ts">
  import { onMount } from 'svelte';
  import { formatDate, formatMonth } from '#lib/client/dates.ts';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { Previews } from '#lib/client/messages/previews.ts';
  import { SharedItems } from '#lib/client/messages/shared-items.svelte.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import Attachment from './Attachment.svelte';
  import MediaTile from './MediaTile.svelte';
  import MediaViewer from './MediaViewer.svelte';
  import Pane from './Pane.svelte';

  interface Props {
    mailbox: Mailbox;
    chat: Chat;
    onback: () => void;
    /** Opens the chat at the place of a message. */
    onopen: (message: Message) => void;
  }

  let { mailbox, chat, onback, onopen }: Props = $props();

  // Another chat gets a new component, so this never has to change.
  const shared = (() => new SharedItems(mailbox, chat.chatId))();
  const previews = new Previews();
  const task = new Task();
  const kinds = [
    { id: 'media', name: 'Media', nothing: 'There are no pictures or videos in this chat.' },
    { id: 'files', name: 'Files', nothing: 'There are no files in this chat.' },
    { id: 'links', name: 'Links', nothing: 'There are no links in this chat.' }
  ] as const;
  let kind = $state.raw<(typeof kinds)[number]>(kinds[0]);
  let viewer: MediaViewer;
  let choice: HTMLElement;

  onMount(() => {
    choice.querySelector('button')?.focus();
    void task.run(() => shared.load());
    return mailbox.addListener(shared);
  });

  function byMonth<Item extends { message: Message }>(items: readonly Item[]): [string, Item[]][] {
    return [...Map.groupBy(items, ({ message }) => formatMonth(message.sentAt))];
  }
</script>

{#snippet origin(message: Message)}
  <p class="origin muted">
    <span><bdi>{message.author?.name ?? 'You'}</bdi> · {formatDate(message.sentAt)}</span>
    <button onclick={() => onopen(message)}>Show in chat</button>
  </p>
{/snippet}

<Pane title="Media, files and links" subtitle={chat.title} {onback} backLabel="Back to the chat">
  <FailureMessage message={task.failure} />
  <div class="scroller">
    <div class="content">
      <div class="row" role="group" aria-label="What to show" bind:this={choice}>
        {#each kinds as one (one.id)}
          <button aria-pressed={kind.id === one.id} onclick={() => (kind = one)}>
            {one.name} <span class="muted">{shared[one.id].length}</span>
          </button>
        {/each}
      </div>
      <p class="muted" role="status">
        {#if !shared.isComplete}
          Looking through the chat… {shared.checked} messages checked
        {:else if shared[kind.id].length === 0}
          {kind.nothing}
        {/if}
      </p>
      {#if kind.id === 'media'}
        {#each byMonth(shared.media) as [month, items] (month)}
          <section aria-label={month}>
            <h2>{month}</h2>
            <ul class="tiles">
              {#each items as item (item.key)}
                <li><MediaTile {item} {previews} onopen={() => viewer.open(item)} /></li>
              {/each}
            </ul>
          </section>
        {/each}
      {:else if kind.id === 'files'}
        {#each byMonth(shared.files) as [month, items] (month)}
          <section aria-label={month}>
            <h2>{month}</h2>
            <ul>
              {#each items as { key, message, attachment } (key)}
                <li><Attachment {attachment} />{@render origin(message)}</li>
              {/each}
            </ul>
          </section>
        {/each}
      {:else}
        {#each byMonth(shared.links) as [month, items] (month)}
          <section aria-label={month}>
            <h2>{month}</h2>
            <ul>
              {#each items as { key, message, address } (key)}
                <li>
                  <a href={address} target="_blank" rel="noopener noreferrer external">{address}</a>
                  {@render origin(message)}
                </li>
              {/each}
            </ul>
          </section>
        {/each}
      {/if}
    </div>
  </div>
  <MediaViewer bind:this={viewer} items={shared.media} {previews} onshow={onopen} />
</Pane>

<style>
  .scroller {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overscroll-behavior: contain;
  }

  .content {
    width: 100%;
    max-width: var(--conversation-width);
    margin: 0 auto;
    padding: 1rem;
  }

  [aria-pressed='true'] {
    border-color: var(--accent);
    background: var(--own);
  }

  [role='status'] {
    padding-block: 0.75rem;
  }

  /* Months out of view cost nothing, which matters in a chat of many years. */
  section {
    padding-bottom: 1.25rem;
    content-visibility: auto;
    contain-intrinsic-size: auto 20rem;
  }

  h2 {
    padding-block: 0.25rem 0.5rem;
    font-size: 1rem;
  }

  ul {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .tiles {
    grid-template-columns: repeat(auto-fill, minmax(6.5rem, 1fr));
  }

  ul:not(.tiles) li {
    padding: 0.75rem 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--raised);
  }

  .origin {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.75rem;
    align-items: center;
    justify-content: space-between;
    margin-top: 0.35rem;
  }

  .origin button {
    min-height: 2rem;
    padding: 0.15rem 0.75rem;
    background: none;
    font-size: 0.875rem;
  }
</style>
