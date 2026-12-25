<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { goto, pushState, replaceState } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import type { KeyPair } from '#lib/client/keys/key-pair.ts';
  import { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import { MessageSearch } from '#lib/client/messages/message-search.svelte.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import { unlockedKey } from '#lib/client/unlocked-key.svelte.ts';
  import ChatList from './ChatList.svelte';
  import ConversationView from './ConversationView.svelte';
  import DemoControls from './DemoControls.svelte';
  import IconButton from './IconButton.svelte';
  import SearchResults from './SearchResults.svelte';
  import ShortcutsDialog from './ShortcutsDialog.svelte';

  let { keyPair }: { keyPair: KeyPair } = $props();

  // The key cannot change while this component exists.
  const mailbox = (() => new Mailbox(keyPair, endSession))();
  const search = new MessageSearch(mailbox);
  let query = $state('');
  let startFrom = $state.raw<readonly Message[]>([]);
  let searchField: HTMLInputElement;
  let shortcuts: ShortcutsDialog;
  let sidebar: HTMLElement;

  const selected = $derived(mailbox.chats.find(({ chatId }) => chatId === page.state.chatId));
  /** A search result opens the chat anew, at the place of that message. */
  const viewKey = $derived(`${selected?.chatId}/${startFrom.at(-1)?.messageId}`);

  function endSession() {
    unlockedKey.current = undefined;
    void goto(resolve('/login'), { refreshAll: true });
  }

  function select(chatId: string, message?: Message) {
    startFrom = message ? search.backTo(message) : [];
    // One step back always leads to the list, however many chats were opened.
    if (page.state.chatId) replaceState('', { chatId });
    else pushState('', { chatId });
  }

  async function closeChat() {
    const { chatId } = page.state;
    history.back();
    await tick();
    setTimeout(() => sidebar.querySelector<HTMLElement>(`[data-chat="${chatId}"]`)?.focus());
  }

  function selectNeighbour(step: number) {
    const { chats } = mailbox;
    const index = chats.findIndex(({ chatId }) => chatId === selected?.chatId);
    const neighbour = chats[index < 0 ? 0 : index + step];
    if (neighbour) select(neighbour.chatId);
  }

  function handleKey(event: KeyboardEvent) {
    const isCommand = event.ctrlKey || event.metaKey;
    const shortcut = `${isCommand ? 'Ctrl+' : ''}${event.altKey ? 'Alt+' : ''}${event.key}`;
    const actions: Record<string, () => void> = {
      'Ctrl+k': () => searchField.focus(),
      'Ctrl+/': () => shortcuts.open(),
      'Alt+ArrowDown': () => selectNeighbour(1),
      'Alt+ArrowUp': () => selectNeighbour(-1)
    };
    const action = actions[shortcut];
    if (!action) return;
    event.preventDefault();
    action();
  }

  onMount(() => {
    const stops = [mailbox.addListener(search), mailbox.connect()];
    return () => stops.forEach((stop) => stop());
  });
</script>

<svelte:window onkeydown={handleKey} />
<svelte:head>
  <title>{mailbox.unread > 0 ? `(${mailbox.unread}) ` : ''}Chats · Signal2Web</title>
</svelte:head>

<main class={{ 'has-chat': selected !== undefined }}>
  <div class="sidebar" bind:this={sidebar}>
    <div class="top">
      <h1>Chats</h1>
      <span class="shortcuts">
        <IconButton icon="keyboard" label="Keyboard shortcuts" onclick={() => shortcuts.open()} />
      </span>
      <input
        type="search"
        aria-label="Search chats and messages"
        placeholder="Search"
        autocomplete="off"
        bind:value={query}
        bind:this={searchField}
      />
    </div>
    {#if !mailbox.isConnected}
      <p class="offline" role="status">No connection. Trying again…</p>
    {/if}
    <div class="list">
      {#if query.trim()}
        <SearchResults {query} {search} chats={mailbox.chats} onselect={select} />
      {:else}
        <ChatList chats={mailbox.chats} selectedId={selected?.chatId} onselect={select} />
      {/if}
      <p class="muted lock">
        Your messages are unlocked. They lock when you close or reload this page.
      </p>
    </div>
    <DemoControls {mailbox} onremoved={() => (query = '')} />
  </div>
  {#if selected}
    {#key viewKey}
      <ConversationView {mailbox} chat={selected} {startFrom} onback={closeChat} />
    {/key}
  {:else}
    <p class="muted nothing">Choose a chat to read it.</p>
  {/if}
</main>
<ShortcutsDialog bind:this={shortcuts} />

<style>
  main {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(18rem, 24rem) minmax(0, 1fr);
    min-height: 0;
  }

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

  .list {
    flex: 1;
    overflow-y: auto;
  }

  .lock {
    padding: 0.75rem 0.85rem;
  }

  .offline {
    padding: 0.5rem 0.85rem;
    background: var(--highlight);
    font-size: 0.875rem;
  }

  .nothing {
    place-self: center;
  }

  @media (hover: none) {
    .shortcuts {
      display: none;
    }
  }

  @media (max-width: 48rem) {
    main {
      grid-template-columns: minmax(0, 1fr);
    }

    .sidebar {
      border: 0;
    }

    .has-chat .sidebar,
    .nothing {
      display: none;
    }
  }
</style>
