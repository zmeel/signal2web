<script lang="ts">
  import { formatMoment, formatTime } from '#lib/client/dates.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import { ownReaction } from '#lib/client/messages/outgoing.ts';
  import Attachment from './Attachment.svelte';
  import IconButton from './IconButton.svelte';
  import MessageText from './MessageText.svelte';
  import QuoteBlock from './QuoteBlock.svelte';
  import ReactionList from './ReactionList.svelte';
  import ReactionPicker from './ReactionPicker.svelte';

  interface Props {
    message: Message;
    showsAuthor: boolean;
    /** The one message that the Tab key stops at. */
    isCurrent: boolean;
    isPicking: boolean;
    isHighlighted: boolean;
    onreply: () => void;
    onpick: (isPicking: boolean) => void;
    onreact: (emoji: string) => void;
    onopenquote: (messageId: string) => void;
  }

  let { message, showsAuthor, isCurrent, isPicking, isHighlighted, ...on }: Props = $props();

  const quote = $derived(message.quote);
  const quotedId = $derived(quote?.messageId);
  const tabindex = $derived(isCurrent ? 0 : -1);
  const authorName = $derived(message.author?.name ?? 'You');

  function choose(emoji: string) {
    on.onpick(false);
    on.onreact(emoji);
  }
</script>

<div class={{ line: true, own: !message.author }}>
  <div class={{ bubble: true, highlighted: isHighlighted }}>
    <strong class={{ 'visually-hidden': !showsAuthor }}><bdi>{authorName}</bdi></strong>
    {#if quote}
      <QuoteBlock
        authorName={quote.author?.name}
        text={quote.text}
        onopen={quotedId ? () => on.onopenquote(quotedId) : undefined}
      />
    {/if}
    {#each message.attachments as attachment, index (index)}<Attachment {attachment} />{/each}
    {#if message.text}<MessageText text={message.text} />{/if}
    <time datetime={new Date(message.sentAt).toISOString()} title={formatMoment(message.sentAt)}>
      {formatTime(message.sentAt)}
    </time>
  </div>
  <div class={{ actions: true, visible: isPicking }}>
    <IconButton icon="reply" label="Reply" {tabindex} onclick={on.onreply} />
    <IconButton
      icon="react"
      label="React"
      {tabindex}
      aria-expanded={isPicking}
      onclick={() => on.onpick(!isPicking)}
    />
  </div>
</div>
<div class={{ below: true, own: !message.author }}>
  {#if isPicking}
    <ReactionPicker
      current={ownReaction(message)}
      onchoose={choose}
      onclose={() => on.onpick(false)}
    />
  {/if}
  <ReactionList reactions={message.reactions} onchoose={on.onreact} />
</div>

<style>
  .line {
    display: flex;
    gap: 0.25rem;
    align-items: center;
  }

  .own {
    flex-direction: row-reverse;
  }

  .bubble {
    display: grid;
    gap: 0.3rem;
    max-width: min(34rem, 80%);
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: 0.9rem;
    border-end-start-radius: 0.25rem;
    background: var(--raised);
  }

  .own .bubble {
    border-color: transparent;
    border-end-start-radius: 0.9rem;
    border-end-end-radius: 0.25rem;
    background: var(--own);
  }

  .bubble.highlighted {
    outline: 3px solid var(--accent);
  }

  strong {
    font-size: 0.875rem;
  }

  time {
    justify-self: end;
    color: var(--text-muted);
    font-size: 0.75rem;
  }

  .actions {
    display: flex;
    flex: none;
  }

  .below {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin-top: 0.2rem;
  }

  @media (hover: hover) {
    .actions:not(.visible) {
      opacity: 0;
    }

    .line:hover .actions,
    :global(article:focus-within) .actions {
      opacity: 1;
    }
  }

  @media (max-width: 48rem) {
    .bubble {
      max-width: calc(100% - 5.5rem);
    }
  }
</style>
