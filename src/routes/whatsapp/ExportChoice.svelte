<script lang="ts">
  import {
    describeChat,
    describeLoss,
    findEarlier,
    willReplace,
    type Choice
  } from '#lib/client/whatsapp/choices.ts';
  import { neutralise } from '#lib/client/messages/safe-text.ts';
  import type { StoredChat } from '#lib/client/whatsapp/stored-chat.ts';

  let { choice, stored }: { choice: Choice; stored: readonly StoredChat[] } = $props();

  // Another export gets a new component, so this never has to change.
  const source = (() => choice.source)();
  const facts = describeChat({
    messages: source.messages.length,
    files: source.files,
    from: source.from,
    until: source.until
  });
  const earlier = $derived(findEarlier(choice.title, stored));
  const loss = $derived(earlier && describeLoss(source, earlier));
</script>

<fieldset class="stack">
  <legend>{facts}</legend>
  <label>
    Name of the chat
    <input bind:value={choice.title} required maxlength="100" autocomplete="off" />
  </label>
  <label>
    Which name is yours?
    <select bind:value={choice.own} required>
      <option value="" disabled>Choose your name</option>
      {#each source.people as name, index (name)}
        <option value={String(index)}>{neutralise(name)}</option>
      {/each}
      <option value="none">I wrote nothing in this chat</option>
    </select>
  </label>
  {#if earlier}
    <label class="replace">
      <input
        type="checkbox"
        checked={willReplace(choice, earlier)}
        onchange={({ currentTarget }) => (choice.isReplacing = currentTarget.checked)}
      />
      <span>
        Replace the chat with this name that is here already
        <span class="muted">{describeChat(earlier)}</span>
      </span>
    </label>
    {#if loss}<p class="loss" role="status">{loss}</p>{/if}
  {/if}
</fieldset>

<style>
  fieldset {
    width: 100%;
    min-width: 0;
    margin: 0;
    padding: 1rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }

  legend {
    padding-inline: 0.35rem;
  }

  label {
    display: grid;
    gap: 0.35rem;
  }

  .replace {
    grid-template-columns: auto 1fr;
    gap: 0.75rem;
    align-items: center;
  }

  .replace .muted {
    display: block;
  }

  .loss {
    color: var(--danger);
  }
</style>
