<script lang="ts">
  import { callApi } from '#lib/client/api.ts';
  import { fold } from '#lib/client/messages/message-index.ts';
  import { neutralise } from '#lib/client/messages/safe-text.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import type { ChatDetails } from '#lib/shared/messages.ts';
  import Avatar from './Avatar.svelte';

  type Contact = Omit<ChatDetails, 'chatId'>;

  let { onselect }: { onselect: (chatId: string) => void } = $props();

  const task = new Task();
  let dialog: HTMLDialogElement;
  let query = $state('');
  let contacts = $state.raw<readonly Contact[]>([]);
  const matches = $derived(contacts.filter(({ title }) => fold(title).includes(fold(query))));

  export function open(): void {
    query = '';
    dialog.showModal();
    void task.run(load);
  }

  async function load() {
    const result = await callApi<{ contacts: Contact[] }>('GET', '/api/signal/contacts');
    contacts = result.contacts
      .map((contact) => ({ ...contact, title: neutralise(contact.title) }))
      .toSorted((a, b) => a.title.localeCompare(b.title));
  }

  async function start({ address }: Contact) {
    const { chatId } = await callApi<{ chatId: string }>('POST', '/api/chats', { address });
    dialog.close();
    onselect(chatId);
  }
</script>

<dialog bind:this={dialog} aria-labelledby="new-chat-title">
  <div class="stack">
    <h2 id="new-chat-title">New chat</h2>
    <input type="search" aria-label="Search contacts" placeholder="Search" bind:value={query} />
    <FailureMessage message={task.failure} />
    <p class="muted" role="status">
      {#if contacts.length === 0 && task.isRunning}Loading contacts…
      {:else if matches.length === 0 && !task.failure}No contacts found.{/if}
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
