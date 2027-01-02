<script lang="ts">
  import { onMount } from 'svelte';
  import type { Mailbox } from '#lib/client/messages/mailbox.svelte.ts';
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { SharedItems } from '#lib/client/messages/shared-items.svelte.ts';
  import SharedView from './SharedView.svelte';

  interface Props {
    mailbox: Mailbox;
    chat: Chat;
    onback: () => void;
    onopen: (message: Message) => void;
  }

  let { mailbox, chat, onback, onopen }: Props = $props();

  // Another chat gets a new component, so this never has to change.
  const shared = (() => new SharedItems(mailbox, chat.chatId))();

  onMount(() => mailbox.addListener(shared));
</script>

<SharedView {shared} load={() => shared.load()} chatTitle={chat.title} {onback} {onopen} />
