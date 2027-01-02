<script lang="ts">
  import { formatDuration, formatMoment, formatTime } from '#lib/client/dates.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import { noticeNames, ownReaction } from '#lib/client/messages/outgoing.ts';
  import Avatar from './Avatar.svelte';
  import Attachment from './Attachment.svelte';
  import Icon from './Icon.svelte';
  import IconButton from './IconButton.svelte';
  import MessageText from './MessageText.svelte';
  import { usePhotos } from './photos-context.ts';
  import QuoteBlock from './QuoteBlock.svelte';
  import ReactionList from './ReactionList.svelte';
  import ReactionPicker from './ReactionPicker.svelte';
  import ReceiptMark from './ReceiptMark.svelte';

  interface Props {
    message: Message;
    chatTitle: string | undefined;
    isQuoteDeleted: boolean;
    /** Whether it can be replied to. */
    canAnswer: boolean;
    canSelect: boolean;
    showsAuthor: boolean;
    /** The one message that the Tab key stops at. */
    isCurrent: boolean;
    /** Whether a touch screen shows what can be done with it. */
    isOpen: boolean;
    isPicking: boolean;
    isHighlighted: boolean;
    onreply: () => void;
    onselect: () => void;
    onpick: (isPicking: boolean) => void;
    onreact: (emoji: string) => void;
    onopenquote: (messageId: string) => void;
    onopenreceipts: (() => void) | undefined;
  }

  let {
    message,
    chatTitle,
    isQuoteDeleted,
    canAnswer,
    canSelect,
    showsAuthor,
    isCurrent,
    isOpen,
    isPicking,
    isHighlighted,
    ...on
  }: Props = $props();

  const hasPhotos = usePhotos() !== undefined;
  const quote = $derived(message.quote);
  const quotedId = $derived(quote?.messageId);
  const tabindex = $derived(isCurrent ? 0 : -1);
  const authorName = $derived(message.author?.name ?? 'You');

  const note = $derived.by(() => {
    if (message.isDeleted) return 'Message deleted';
    if (message.remark) return message.text;
    if (!message.notice) return '';
    return `${noticeNames[message.notice]} · open Signal on your phone to see it`;
  });

  const text = $derived(message.remark ? '' : message.text);

  const timerText = $derived(
    `Disappears ${formatDuration(message.expiresIn ?? 0)} after ${message.author ? 'reading' : 'sending'}`
  );

  function choose(emoji: string) {
    on.onpick(false);
    on.onreact(emoji);
  }
</script>

{#snippet facts()}
  <span class="facts">
    <!-- The direction keeps this out of the choice between left-to-right and right-to-left. -->
    <span dir="ltr">
      {#if message.expiresIn}
        <span class="timer" title={timerText}><Icon name="timer" /></span>
        <span class="visually-hidden">{timerText}</span>
      {/if}
      {#if message.isEdited}Edited{/if}
      <time datetime={new Date(message.sentAt).toISOString()} title={formatMoment(message.sentAt)}>
        {formatTime(message.sentAt)}
      </time>
      {#if message.receipts && !message.isDeleted}
        <ReceiptMark counts={message.receipts} {tabindex} onopen={on.onopenreceipts} />
      {/if}
    </span>
  </span>
{/snippet}

<div class={{ line: true, own: !message.author }}>
  <div class={{ bubble: true, highlighted: isHighlighted }}>
    {#if chatTitle}<p class="origin"><bdi>{chatTitle}</bdi></p>{/if}
    <strong class={{ 'visually-hidden': !showsAuthor }}>
      {#if showsAuthor && hasPhotos && message.author}
        <Avatar name={authorName} address={message.author.address} isSmall />
      {/if}
      <bdi>{authorName}</bdi>
    </strong>
    {#if quote}
      <QuoteBlock
        authorName={quote.author?.name}
        text={isQuoteDeleted ? 'Message deleted' : quote.text}
        onopen={quotedId ? () => on.onopenquote(quotedId) : undefined}
      />
    {/if}
    {#each message.attachments as attachment, index (index)}<Attachment {attachment} />{/each}
    {#if note}
      <p class="note">
        {note}
        {#if !text}{@render facts()}{/if}
      </p>
    {/if}
    {#if text}
      <MessageText {text}>{@render facts()}</MessageText>
    {:else if !note}
      {@render facts()}
    {/if}
  </div>
  {#if canSelect}
    <div class={{ actions: true, visible: isPicking, open: isOpen }}>
      {#if canAnswer}
        <IconButton icon="reply" label="Reply" {tabindex} onclick={on.onreply} />
        <IconButton
          icon="react"
          label="React"
          {tabindex}
          aria-expanded={isPicking}
          onclick={() => on.onpick(!isPicking)}
        />
      {/if}
      <span class="wide">
        <IconButton icon="select" label="Select" {tabindex} onclick={on.onselect} />
      </span>
    </div>
  {/if}
</div>
{#if isPicking || message.reactions.length > 0}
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
{/if}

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
    /* Without this, a long line that does not wrap would stick out of the bubble. */
    grid-template-columns: minmax(0, auto);
    gap: 0.2rem;
    max-width: min(34rem, 80%);
    padding: 0.4rem 0.75rem;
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
    display: flex;
    gap: 0.4rem;
    align-items: center;
    font-size: 0.875rem;
  }

  strong bdi {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .facts {
    float: inline-end;
    justify-self: end;
    /* Level with the last line of the text, or below it if there is no room. */
    margin-block-start: 0.35rem;
    margin-inline-start: 0.75rem;
    color: var(--text-muted);
    font-size: 0.75rem;
    font-style: normal;
    white-space: nowrap;
    user-select: none;
  }

  .facts > span {
    display: flex;
    gap: 0.3rem;
    align-items: center;
  }

  .timer :global(svg) {
    width: 0.95rem;
    height: 0.95rem;
  }

  .origin {
    color: var(--text-muted);
    font-size: 0.8125rem;
  }

  .note {
    display: flow-root;
    color: var(--text-muted);
    font-style: italic;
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

  /* Without a mouse, a tap on the message shows the buttons below it. Until then they take
     no room, but a screen reader or a keyboard can still reach them. */
  @media (hover: none) {
    .line {
      flex-wrap: wrap;
    }

    .bubble {
      max-width: min(34rem, 88%);
    }

    .actions {
      flex-basis: 100%;
    }

    .own .actions {
      justify-content: end;
    }

    :global(article:not(:focus-visible, :has(:focus-visible))) .actions:not(.visible, .open) {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }

  @media (hover: hover) and (max-width: 48rem) {
    .bubble {
      max-width: calc(100% - 5.5rem);
    }

    /* The button above the messages does the same. */
    .wide {
      display: none;
    }
  }
</style>
