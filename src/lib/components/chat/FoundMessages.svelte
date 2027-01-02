<script lang="ts">
  import { formatRecent } from '#lib/client/dates.ts';
  import { fold } from '#lib/client/messages/message-index.ts';
  import type { Message } from '#lib/client/messages/open-sealed.ts';
  import { previewText } from '#lib/client/messages/outgoing.ts';

  interface Props {
    query: string;
    messages: readonly Message[];
    titleOf: (message: Message) => string;
    onselect: (message: Message) => void;
  }

  let { query, messages, titleOf, onselect }: Props = $props();

  /** The part of the text around the first match, so it is visible in one line. */
  function excerpt(message: Message): string {
    const text = previewText(message);
    const [word = ''] = fold(query.trim()).split(/\s+/);
    const start = fold(text).indexOf(word) - 20;
    // Continues to the next space, so the excerpt does not begin inside a word.
    return start > 0 ? `…${text.slice(start).replace(/^\S*\s/, '')}` : text;
  }
</script>

<ul aria-label="Found messages">
  {#each messages as message (message.messageId)}
    <li>
      <button onclick={() => onselect(message)}>
        <span class="line">
          <strong><bdi>{titleOf(message)}</bdi></strong>
          <span class="muted">
            {message.isArchived ? 'Archived · ' : ''}{formatRecent(message.sentAt)}
          </span>
        </span>
        <span class="excerpt" dir="auto">{excerpt(message)}</span>
      </button>
    </li>
  {/each}
</ul>

<style>
  ul {
    margin: 0;
    padding: 0.25rem;
    list-style: none;
  }

  button {
    width: 100%;
    padding: 0.5rem 0.6rem;
    border: 0;
    background: none;
    text-align: start;
  }

  button:hover {
    background: var(--shade);
  }

  .line {
    display: flex;
    gap: 0.5rem;
    justify-content: space-between;
  }

  .excerpt {
    display: -webkit-box;
    overflow: hidden;
    color: var(--text-muted);
    font-size: 0.875rem;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }
</style>
