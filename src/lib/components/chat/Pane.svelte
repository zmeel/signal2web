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
    actions: Snippet;
    children: Snippet;
  }

  let { title, subtitle, chat, onback, actions, children, ...rest }: Props = $props();
</script>

<section aria-labelledby="pane-title" {...rest}>
  <header>
    <span class="back"><IconButton icon="back" label="Back to chats" onclick={onback} /></span>
    {#if chat}<Avatar name={chat.title} address={chat.address} />{/if}
    <div class="titles">
      <!-- On a phone, this is the only part of the page that is visible. -->
      <h1 id="pane-title"><bdi>{title}</bdi></h1>
      {#if subtitle}<p class="muted">{subtitle}</p>{/if}
    </div>
    {@render actions()}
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

  @media (max-width: 48rem) {
    .back {
      display: block;
    }

    header {
      padding-inline: 0.25rem;
    }
  }
</style>
