<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { pushState } from '$app/navigation';
  import { page } from '$app/state';
  import { goBack } from '#lib/client/go-back.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import { describeChat } from '#lib/client/whatsapp/choices.ts';
  import { fetchMessages, type StoredChat } from '#lib/client/whatsapp/stored-chat.ts';
  import { asChat, StoredConversation } from '#lib/client/whatsapp/stored-conversation.svelte.ts';
  import IconButton from '#lib/components/chat/IconButton.svelte';
  import MessageFeed from '#lib/components/chat/MessageFeed.svelte';
  import Pane from '#lib/components/chat/Pane.svelte';
  import SharedView from '#lib/components/chat/SharedView.svelte';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import ChatResults from './ChatResults.svelte';

  let { chat, onback }: { chat: StoredChat; onback: () => void } = $props();

  // Another chat gets a new component, so this never has to change.
  const shown = (() => asChat(chat))();
  const task = new Task();
  let conversation = $state.raw<StoredConversation>();
  let feed = $state<MessageFeed>();
  let searchField: HTMLInputElement;
  let mediaButton: HTMLElement | undefined;
  let query = $state('');
  let isSearching = $state(false);
  const showsResults = $derived(isSearching && query.trim() !== '');
  const showsShared = $derived(page.state.showsShared === true && conversation !== undefined);

  onMount(() => void task.run(load));

  async function load() {
    conversation = new StoredConversation(chat, await fetchMessages(chat));
    await tick();
    feed?.focusCurrent();
  }

  async function show(message: Message) {
    isSearching = false;
    conversation?.showAround(message);
    await tick();
    await feed?.goTo(message.messageId, { highlights: true });
  }

  function openShared() {
    pushState('', { ...page.state, showsShared: true });
  }

  async function showFromShared(message: Message) {
    await goBack();
    await show(message);
  }

  // Also after a step back with the browser.
  $effect(() => {
    if (showsShared) return () => mediaButton?.focus();
    return undefined;
  });

  async function showNewest() {
    conversation?.showNewest();
    await tick();
    feed?.scrollToNewest();
    feed?.focusCurrent();
  }

  function handleKey(event: KeyboardEvent) {
    const isShortcut = (event.ctrlKey || event.metaKey) && event.key === 'k';
    if (!isShortcut || showsShared) return;
    event.preventDefault();
    searchField.focus();
  }
</script>

<svelte:window onkeydown={handleKey} />
<svelte:head>
  <title>{chat.title} · Signal2Web</title>
</svelte:head>

<main>
  <div class={{ chat: true, covered: showsShared }}>
    <Pane
      title={chat.title}
      subtitle="WhatsApp · {describeChat(chat)}"
      chat={shown}
      {onback}
      backLabel="Back to your WhatsApp chats"
    >
      {#snippet actions()}
        <IconButton
          icon="media"
          label="Media, files and links"
          disabled={!conversation}
          onclick={openShared}
          {@attach (button: HTMLElement) => {
            mediaButton = button;
          }}
        />
      {/snippet}
      <div class="search">
        <input
          type="search"
          aria-label="Search in this chat"
          placeholder="Search in this chat"
          autocomplete="off"
          disabled={!conversation}
          bind:value={query}
          bind:this={searchField}
          oninput={() => (isSearching = true)}
          onfocus={() => (isSearching = true)}
        />
      </div>
      <FailureMessage message={task.failure} />
      {#if !conversation && task.isRunning}<p class="note" role="status">Opening the chat…</p>{/if}
      {#if conversation}
        <div class="area">
          <div class="feed" inert={showsResults}>
            <MessageFeed
              bind:this={feed}
              chat={shown}
              {conversation}
              {task}
              isReadOnly
              onleave={() => searchField.focus()}
            />
            {#if conversation.newer}
              <button class="newest" onclick={showNewest}>Go to the newest messages</button>
            {/if}
          </div>
          {#if showsResults}
            <div class="results">
              <ChatResults {query} {conversation} onselect={show} />
            </div>
          {/if}
        </div>
      {/if}
    </Pane>
  </div>
  {#if conversation && showsShared}
    <SharedView
      shared={conversation.shared}
      chatTitle={chat.title}
      onback={goBack}
      onopen={showFromShared}
    />
  {/if}
</main>

<style>
  main {
    display: grid;
    flex: 1;
    grid-template: minmax(0, 1fr) / minmax(0, 1fr);
    min-height: 0;
  }

  /* In these styles, the links at the top float above the page. */
  @media (min-width: 48.01rem) {
    :global(:root:is([data-theme='liquid-glass'], [data-theme='field-glass'])) main {
      margin-top: 0.6rem;
    }
  }

  main > :global(*) {
    grid-area: 1 / 1;
  }

  .chat {
    display: grid;
    min-width: 0;
    min-height: 0;
  }

  /* Still there, so that it keeps its place. */
  .covered {
    visibility: hidden;
  }

  .search {
    padding: 0.5rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--raised);
  }

  .search input {
    display: block;
    max-width: var(--conversation-width);
    margin: 0 auto;
  }

  .note {
    padding: 1rem;
  }

  .area {
    display: grid;
    position: relative;
    flex: 1;
    min-height: 0;
  }

  .feed {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .newest {
    align-self: center;
    margin: 0.5rem;
  }

  /* Over the messages, which keep their place in the meantime. */
  .results {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    background: var(--surface);
  }
</style>
