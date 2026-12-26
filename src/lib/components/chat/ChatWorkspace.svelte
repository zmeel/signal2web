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
  import ArchiveView from './ArchiveView.svelte';
  import ConversationView from './ConversationView.svelte';
  import NewChatDialog from './NewChatDialog.svelte';
  import SharedView from './SharedView.svelte';
  import ShortcutsDialog from './ShortcutsDialog.svelte';
  import Sidebar from './Sidebar.svelte';

  let { keyPair }: { keyPair: KeyPair } = $props();

  // The key cannot change while this component exists.
  const mailbox = (() => new Mailbox(keyPair, endSession))();
  const search = new MessageSearch(mailbox);
  let startFrom = $state.raw<Message>();
  let newChat: NewChatDialog;
  let shortcuts: ShortcutsDialog;
  let sidebar: Sidebar;

  const selected = $derived(mailbox.find(page.state.chatId));
  const showsArchive = $derived(page.state.showsArchivedMessages === true);
  const isPaneOpen = $derived(showsArchive || selected !== undefined);
  /** Between two entries of the history, the page keeps what it shows. */
  let isMoving = $state(false);
  const showsShared = $derived(isMoving || page.state.showsShared === true);
  /** A search result opens the chat anew, at the place of that message. */
  const viewKey = $derived(`${selected?.chatId}/${startFrom?.messageId}`);

  function endSession() {
    unlockedKey.current = undefined;
    void goto(resolve('/login'), { refreshAll: true });
  }

  async function select(chatId: string, message?: Message) {
    await open(message?.isArchived ? { showsArchivedMessages: true } : { chatId }, message);
  }

  async function startChat(chatId: string) {
    // The chat may be new, so make sure that it is in the list.
    await mailbox.loadChats();
    await select(chatId);
  }

  function openArchive() {
    return open({ showsArchivedMessages: true });
  }

  function openShared() {
    pushState('', { ...page.state, showsShared: true });
  }

  /** Goes one step back in the history, which the browser does only a moment later. */
  async function closeShared() {
    const isDone = new Promise((done) => addEventListener('popstate', done, { once: true }));
    history.back();
    await isDone;
    await tick();
  }

  async function open(state: App.PageState, message?: Message) {
    isMoving = page.state.showsShared === true;
    if (isMoving) await closeShared();
    startFrom = message;
    // One step back always leads to the list, however many chats were opened.
    if (page.state.chatId || page.state.showsArchivedMessages) replaceState('', state);
    else pushState('', state);
    isMoving = false;
  }

  async function closePane() {
    const { chatId } = page.state;
    history.back();
    await tick();
    setTimeout(() => sidebar.focusChat(chatId));
  }

  function handleKey(event: KeyboardEvent) {
    const isCommand = event.ctrlKey || event.metaKey;
    const shortcut = `${isCommand ? 'Ctrl+' : ''}${event.altKey ? 'Alt+' : ''}${event.key}`;
    const actions: Record<string, () => void> = {
      'Ctrl+k': () => sidebar.focusSearch(),
      'Ctrl+/': () => shortcuts.open(),
      'Alt+ArrowDown': () => sidebar.selectNeighbour(1),
      'Alt+ArrowUp': () => sidebar.selectNeighbour(-1)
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

<main>
  <div class={{ side: true, covered: isPaneOpen }}>
    <Sidebar
      bind:this={sidebar}
      {mailbox}
      {search}
      selectedId={selected?.chatId}
      onselect={select}
      onopenarchive={openArchive}
      onnewchat={() => newChat.open()}
      onshortcuts={() => shortcuts.open()}
    />
  </div>
  {#if showsArchive}
    {#key viewKey}
      <ArchiveView {mailbox} {startFrom} onback={closePane} />
    {/key}
  {:else if selected && showsShared}
    {#key selected.chatId}
      <SharedView
        {mailbox}
        chat={selected}
        onback={closeShared}
        onopen={(message) => select(message.chatId, message)}
      />
    {/key}
  {:else if selected}
    {#key viewKey}
      <ConversationView
        {mailbox}
        chat={selected}
        {startFrom}
        onback={closePane}
        onopenshared={openShared}
      />
    {/key}
  {:else}
    <p class="muted nothing">Choose a chat to read it.</p>
  {/if}
</main>
<NewChatDialog bind:this={newChat} onselect={startChat} />
<ShortcutsDialog bind:this={shortcuts} />

<style>
  main {
    display: grid;
    flex: 1;
    grid-template-columns: minmax(18rem, 24rem) minmax(0, 1fr);
    min-height: 0;
  }

  .side {
    display: grid;
    min-height: 0;
  }

  .nothing {
    place-self: center;
  }

  @media (max-width: 48rem) {
    main {
      grid-template-columns: minmax(0, 1fr);
    }

    .covered,
    .nothing {
      display: none;
    }
  }
</style>
