<script lang="ts">
  import { onDestroy } from 'svelte';
  import { callApi } from '#lib/client/api.ts';
  import { fold } from '#lib/client/messages/message-index.ts';
  import { neutralise } from '#lib/client/messages/safe-text.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { ChatDetails } from '#lib/shared/messages.ts';
  import Avatar from './Avatar.svelte';

  type Contact = Omit<ChatDetails, 'chatId'>;
  interface ContactList {
    contacts: Contact[];
    isComplete: boolean;
  }

  let { onselect }: { onselect: (chatId: string) => void } = $props();

  const loading = new Task();
  const task = new Task();
  let dialog: HTMLDialogElement;
  let isComplete = $state(true);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let query = $state('');
  let contacts = $state.raw<readonly Contact[]>([]);
  const matches = $derived(contacts.filter(({ title }) => fold(title).includes(fold(query))));

  export function open(): void {
    query = '';
    dialog.showModal();
    void loading.run(load);
  }

  /** Until the server has collected everything, new names keep appearing. */
  async function load() {
    clearTimeout(timer);
    const result = await callApi<ContactList>('GET', '/api/signal/contacts');
    contacts = result.contacts
      .map((contact) => ({ ...contact, title: neutralise(contact.title) }))
      .toSorted((a, b) => a.title.localeCompare(b.title));
    isComplete = result.isComplete;
    if (!isComplete && dialog.open) timer = setTimeout(() => void loading.run(load), 3000);
  }

  function stop() {
    clearTimeout(timer);
    isComplete = true;
  }

  onDestroy(stop);

  async function start({ address }: Contact) {
    const { chatId } = await callApi<{ chatId: string }>('POST', '/api/chats', { address });
    dialog.close();
    onselect(chatId);
  }
</script>

<dialog bind:this={dialog} aria-labelledby="new-chat-title" onclose={stop}>
  <div class="stack">
    <h2 id="new-chat-title">New chat</h2>
    <input type="search" aria-label="Search contacts" placeholder="Search" bind:value={query} />
    <FailureMessage message={task.failure || loading.failure} />
    <p class="muted" role="status">
      {#if contacts.length === 0 && loading.isRunning}Loading contacts…
      {:else if !isComplete}Still collecting your contacts from Signal. The first time, this can
        take a few minutes.
      {:else if matches.length === 0 && !loading.failure}No contacts found.{/if}
    </p>
    <ul aria-label="Contacts">
      {#each matches as contact (contact.address)}
        <li>
          <button disabled={task.isRunning} onclick={() => task.run(() => start(contact))}>
            <Avatar name={contact.title} address={contact.address} />
            <span class="name">
              <bdi>{contact.title}</bdi>
              {#if contact.kind === 'group'}<span class="muted">Group</span>{/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
    <button onclick={() => dialog.close()}>Cancel</button>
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

  ul {
    height: 45dvh;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  li button {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    width: 100%;
    padding: 0.5rem;
    border: 0;
    background: none;
    text-align: start;
  }

  li button:hover {
    background: light-dark(rgb(0 0 0 / 0.04), rgb(255 255 255 / 0.05));
  }

  .name {
    display: grid;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  p:empty {
    display: none;
  }
</style>
