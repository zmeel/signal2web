<script lang="ts">
  import { count } from '#lib/client/count.ts';
  import { formatDate } from '#lib/client/dates.ts';
  import type { ChosenChat } from '#lib/client/history-import/history-importer.ts';
  import type { ExportedChatSummary } from '#lib/client/history-import/overview.ts';
  import { neutralise } from '#lib/client/messages/safe-text.ts';
  import type { OpenedExport } from './ExportChooser.svelte';

  interface Props {
    opened: OpenedExport;
    onchoose: (chats: ChosenChat[]) => void;
    oncancel: () => void;
  }

  let { opened, onchoose, oncancel }: Props = $props();

  // Another export gets a new component, so these never have to change.
  const chats = (() => opened.overview.chats)();
  const taken = new Set(chats.map(({ address }) => address));
  const groups = (() => opened.contacts)()
    .filter(({ kind, address }) => kind === 'group' && !taken.has(address))
    .toSorted((a, b) => a.title.localeCompare(b.title));

  let chosen = $state(chats.map(({ key }) => key));
  /** What the user chose for groups that were not recognised, by the number of the chat. */
  const addresses = $state<Record<string, string>>(
    Object.fromEntries(chats.map(({ key, formerAddress }) => [key, formerAddress]))
  );

  const selected = $derived(chats.filter(({ key }) => chosen.includes(key)));
  const total = $derived(selected.reduce((sum, { messages }) => sum + messages, 0));

  function finish(event: SubmitEvent) {
    event.preventDefault();
    onchoose(
      selected.map((chat) => ({
        ...chat,
        address: chat.address ?? addresses[chat.key] ?? chat.formerAddress
      }))
    );
  }

  function describe({ messages, firstAt, lastAt, isArchived }: ExportedChatSummary): string {
    const [first, last] = [formatDate(firstAt), formatDate(lastAt)];
    const period = first === last ? first : `${first} – ${last}`;
    return [count(messages, 'message'), period, isArchived && 'Archived']
      .filter(Boolean)
      .join(' · ');
  }
</script>

<form class="card stack" aria-labelledby="chats-title" onsubmit={finish}>
  <h2 id="chats-title">3. Choose what to import</h2>
  {#if chats.length === 0}
    <p>This export contains no messages that can be imported.</p>
  {:else}
    <p class="muted">
      Messages that are here already are not added again, but they get the photos and files that
      they miss. Disappearing messages are not part of an export.
    </p>
    <div class="row">
      <button type="button" onclick={() => (chosen = chats.map(({ key }) => key))}>
        Select all
      </button>
      <button type="button" onclick={() => (chosen = [])}>Select none</button>
    </div>
    <ul aria-label="Chats in the export">
      {#each chats as chat (chat.key)}
        <li>
          <label class="chat">
            <input type="checkbox" value={chat.key} bind:group={chosen} />
            <span>
              <bdi>{chat.title}</bdi>
              <span class="muted facts">{describe(chat)}</span>
            </span>
          </label>
          {#if !chat.address && chosen.includes(chat.key)}
            <label class="match">
              <span>Which group is “<bdi>{chat.title}</bdi>”?</span>
              <select bind:value={addresses[chat.key]}>
                <option value={chat.formerAddress}>A group I am no longer in (read only)</option>
                {#each groups as { address, title } (address)}
                  <option value={address}>{neutralise(title)}</option>
                {/each}
              </select>
            </label>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  <div class="row">
    <button type="submit" class="primary" disabled={selected.length === 0}>
      Import {count(total, 'message')}
    </button>
    <button type="button" onclick={oncancel}>Choose another export</button>
  </div>
</form>

<style>
  ul {
    display: grid;
    gap: 0.75rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chat {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    overflow-wrap: anywhere;
  }

  .facts {
    display: block;
    font-size: 0.875rem;
  }

  .match {
    display: grid;
    gap: 0.35rem;
    margin: 0.5rem 0 0 2rem;
  }
</style>
