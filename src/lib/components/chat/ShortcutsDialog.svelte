<script lang="ts">
  let dialog: HTMLDialogElement;

  const shortcuts = [
    ['Ctrl+K', 'Search'],
    ['Alt+↓ and Alt+↑', 'Next or previous chat'],
    ['Enter', 'Send the message'],
    ['Shift+Enter', 'Start a new line'],
    ['↑ in an empty message field', 'Go to the messages'],
    ['↑ and ↓ on a message', 'Previous or next message'],
    ['R on a message', 'Reply'],
    ['E on a message', 'React with an emoji'],
    ['X on a chat or message', 'Select, to pin, archive or delete several'],
    ['Delete on a message', 'Ask how to delete it'],
    ['← and → in an opened picture', 'Newer or older picture'],
    ['Esc', 'Back to the message field, or cancel'],
    ['Ctrl+/', 'Show this list']
  ] as const;

  export function open(): void {
    dialog.showModal();
  }
</script>

<dialog bind:this={dialog} aria-labelledby="shortcuts-title">
  <div class="stack">
    <h2 id="shortcuts-title">Keyboard shortcuts</h2>
    <dl>
      {#each shortcuts as [keys, action] (keys)}
        <div>
          <dt>{keys}</dt>
          <dd>{action}</dd>
        </div>
      {/each}
    </dl>
    <p class="muted">On a Mac, use ⌘ instead of Ctrl.</p>
    <button onclick={() => dialog.close()}>Close</button>
  </div>
</dialog>

<style>
  dialog {
    max-width: 32rem;
    padding: 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--text);
  }

  dialog::backdrop {
    background: rgb(0 0 0 / 0.5);
  }

  dl {
    display: grid;
    gap: 0.5rem;
    margin: 0;
  }

  dl div {
    display: grid;
    grid-template-columns: 13rem 1fr;
    gap: 1rem;
  }

  dt {
    font-weight: 600;
  }

  dd {
    margin: 0;
  }
</style>
