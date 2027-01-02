<script lang="ts">
  import { untrack } from 'svelte';
  import { formatSize } from '#lib/client/count.ts';
  import { describeChat } from '#lib/client/whatsapp/choices.ts';
  import type { StoredChat } from '#lib/client/whatsapp/stored-chat.ts';
  import { whatsAppApi } from '#lib/client/whatsapp/whatsapp-api.ts';
  import Avatar from '#lib/components/chat/Avatar.svelte';
  import ConfirmButton from '#lib/components/ConfirmButton.svelte';

  interface Props {
    /** Newest first. */
    chats: readonly StoredChat[];
    /** The one that the user comes back from. */
    lastOpened: string | undefined;
    onopen: (chatId: string) => void;
    /** Called when a chat is gone. */
    ondelete: () => Promise<void>;
  }

  let { chats, lastOpened, onopen, ondelete }: Props = $props();

  async function remove(chatId: string) {
    await whatsAppApi.delete(chatId);
    await ondelete();
  }
</script>

{#if chats.length === 0}
  <p>
    Here you can keep chats that you exported from WhatsApp, and search in them. They stay apart
    from your chats in Signal, and nobody else can read them.
  </p>
{:else}
  <section class="card" aria-label="Stored chats">
    <ul class="rows">
      {#each chats as chat (chat.chatId)}
        <li>
          <button
            class="chat"
            onclick={() => onopen(chat.chatId)}
            {@attach (button) => {
              if (untrack(() => chat.chatId === lastOpened)) button.focus();
            }}
          >
            <Avatar name={chat.title} address={chat.title} />
            <span class="facts">
              <strong><bdi>{chat.title}</bdi></strong>
              <span class="muted">{describeChat(chat)} · {formatSize(chat.size)}</span>
            </span>
          </button>
          <ConfirmButton
            label="Delete"
            itemName={chat.title}
            icon="delete"
            question="Delete “{chat.title}”?"
            consequence="The messages, photos and files of this WhatsApp chat are permanently deleted here. Nothing changes in WhatsApp itself."
            onconfirm={() => remove(chat.chatId)}
          />
        </li>
      {/each}
    </ul>
  </section>
{/if}

<style>
  .card {
    padding-block: 0.25rem;
  }

  li {
    flex-wrap: nowrap;
  }

  .chat {
    display: flex;
    flex: 1;
    gap: 0.75rem;
    align-items: center;
    min-width: 0;
    padding: 0.25rem;
    border: 0;
    background: none;
    text-align: start;
  }

  .chat:hover {
    background: var(--shade);
  }

  .facts {
    display: grid;
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
