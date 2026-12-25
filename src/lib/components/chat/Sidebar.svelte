<script lang="ts">
  import { tick } from 'svelte';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import type { MessageSearch } from '#lib/client/messages/message-search.svelte.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import { Selection } from '#lib/client/messages/selection.svelte.ts';
  import AccountPanel from '#lib/components/signal/AccountPanel.svelte';
  import ChatActions from './ChatActions.svelte';
  import ChatList from './ChatList.svelte';
  import IconButton from './IconButton.svelte';
  import SearchResults from './SearchResults.svelte';
  import SelectionBar from './SelectionBar.svelte';

  interface Props {
    mailbox: Mailbox;
    search: MessageSearch;
    selectedId: string | undefined;
    onselect: (chatId: string, message?: Message) => void;
    onopenarchive: () => void;
    onshortcuts: () => void;
    onnewchat: () => void;
  }

  let { mailbox, search, selectedId, onselect, onopenarchive, onshortcuts, onnewchat }: Props =
    $props();

  const selection = new Selection();
  let query = $state('');
  let showsArchive = $state(false);
  let searchField: HTMLInputElement;
  let sidebar: HTMLElement;

  const chats = $derived(showsArchive ? mailbox.archived : mailbox.active);
  const isSearching = $derived(query.trim() !== '');

  export function focusSearch(): void {
    searchField.focus();
  }

  export function focusChat(chatId: string | undefined): void {
    const button = sidebar.querySelector<HTMLElement>(`[data-chat="${chatId}"]`);
    (button ?? searchField).focus();
  }

  /** Opens the chat before or after the current one. */
  export function selectNeighbour(step: number): void {
    const index = chats.findIndex(({ chatId }) => chatId === selectedId);
    const neighbour = chats[index < 0 ? 0 : index + step];
    if (neighbour) onselect(neighbour.chatId);
  }

  function toggleArchive() {
    showsArchive = !showsArchive;
    query = '';
    selection.stop();
  }

  async function finishSelecting() {
    selection.stop();
    await tick();
    focusChat(chats[0]?.chatId);
  }
</script>

<div class="sidebar" bind:this={sidebar}>
  <div class="top">
    <h1>{showsArchive ? 'Archive' : 'Chats'}</h1>
    <span class="tools">
      <IconButton icon="new" label="New chat" onclick={onnewchat} />
      <IconButton
        icon="select"
        label="Select chats"
        aria-pressed={selection.isActive}
        disabled={isSearching}
        onclick={() => (selection.isActive ? selection.stop() : selection.choose([]))}
      />
      <IconButton
        icon={showsArchive ? 'back' : 'archive'}
        label={showsArchive ? 'Leave the archive' : 'Open the archive'}
        onclick={toggleArchive}
      />
      <span class="shortcuts">
        <IconButton icon="keyboard" label="Keyboard shortcuts" onclick={onshortcuts} />
      </span>
    </span>
    <input
      type="search"
      aria-label="Search chats and messages"
      placeholder="Search"
      autocomplete="off"
      bind:value={query}
      bind:this={searchField}
      oninput={() => selection.stop()}
    />
  </div>
  {#if !mailbox.isConnected}
    <p class="offline" role="status">No connection. Trying again…</p>
  {/if}
  <div class="list">
    {#if isSearching}
      <SearchResults {query} {search} chats={mailbox.chats} {onselect} />
    {:else}
      {#if showsArchive}
        <button class="messages" onclick={onopenarchive}>Archived messages</button>
        {#if chats.length === 0}<p class="muted note">There are no archived chats.</p>{/if}
      {/if}
      <ChatList {chats} {selectedId} {selection} {onselect} />
    {/if}
    <p class="muted note">
      Your messages are unlocked. They lock when you close or reload this page.
    </p>
  </div>
  {#if selection.isActive}
    <SelectionBar label="Selected chats" {selection} allIds={chats.map(({ chatId }) => chatId)}>
      <ChatActions
        chats={chats.filter(({ chatId }) => selection.has(chatId))}
        ondone={finishSelecting}
      />
    </SelectionBar>
  {:else}
    <AccountPanel {mailbox} onremoved={() => (query = '')} />
  {/if}
</div>

<style>
  .sidebar {
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-inline-end: 1px solid var(--border);
    background: var(--raised);
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    padding: 0.5rem 0.75rem;
  }

  .tools {
    display: flex;
  }

  .list {
    flex: 1;
    overflow-y: auto;
  }

  .note {
    padding: 0.75rem 0.85rem;
  }

  .messages {
    margin: 0.5rem 0.75rem;
  }

  .offline {
    padding: 0.5rem 0.85rem;
    background: var(--highlight);
    font-size: 0.875rem;
  }

  @media (hover: none) {
    .shortcuts {
      display: none;
    }
  }

  @media (max-width: 48rem) {
    .sidebar {
      border: 0;
    }
  }
</style>
