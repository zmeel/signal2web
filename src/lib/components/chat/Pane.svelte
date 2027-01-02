<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAttributes } from 'svelte/elements';
  import type { Chat } from '#lib/client/messages/open-sealed.ts';
  import Avatar from './Avatar.svelte';
  import IconButton from './IconButton.svelte';

  interface Props extends HTMLAttributes<HTMLElement> {
    title: string;
    subtitle?: string;
    chat?: Chat;
    onback: () => void;
    /** For a pane that belongs to a chat. It has a way back on every screen. */
    backLabel?: string;
    actions?: Snippet;
    children: Snippet;
  }

  let { title, subtitle, chat, onback, backLabel, actions, children, ...rest }: Props = $props();

  // There can be two, of which one covers the other.
  const id = $props.id();
</script>

<section aria-labelledby={id} {...rest}>
  <header>
    <span class={{ back: true, always: backLabel }}>
      <IconButton icon="back" label={backLabel ?? 'Back to chats'} onclick={onback} />
    </span>
    {#if chat}<Avatar name={chat.title} address={chat.address} />{/if}
    <div class="titles">
      <!-- On a phone, this is the only part of the page that is visible. -->
      <h1 {id}><bdi>{title}</bdi></h1>
      {#if subtitle}<p class="muted">{subtitle}</p>{/if}
    </div>
    {@render actions?.()}
  </header>
  {@render children()}
</section>

<style>
  section {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  header {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    min-height: 3.8rem;
    padding: 0.5rem 1rem;
    border-bottom: 1px solid var(--border);
    background: var(--raised);
  }

  .titles {
    flex: 1;
    min-width: 0;
  }

  h1 {
    overflow: hidden;
    font-size: 1.125rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .back {
    display: none;
  }

  .always {
    display: block;
  }

  @media (max-width: 48rem) {
    .back {
      display: block;
    }

    header {
      padding-inline: 0.25rem;
    }
  }
</style>
