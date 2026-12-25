<script lang="ts">
  import type { Chat, Message } from '#lib/client/messages/open-sealed.ts';
  import { previewText, sendDraft } from '#lib/client/messages/outgoing.ts';
  import { Task } from '#lib/client/task.svelte.ts';
  import FailureMessage from '#lib/components/FailureMessage.svelte';
  import { maximumAttachments, maximumTextLength } from '#lib/shared/messages.ts';
  import IconButton from './IconButton.svelte';
  import QuoteBlock from './QuoteBlock.svelte';

  interface Props {
    chat: Chat;
    /** Remembers unfinished text while another chat is open. */
    drafts: Record<string, string>;
    replyTo: Message | undefined;
    onsent: () => Promise<void>;
    /** Called for the up arrow in an empty field. */
    onleave: () => void;
  }

  let { chat, drafts, replyTo = $bindable(), onsent, onleave }: Props = $props();

  const task = new Task();
  let field: HTMLTextAreaElement;
  let picker: HTMLInputElement;
  // The chat never changes while this component exists.
  let text = $state((() => drafts[chat.chatId] ?? '')());
  let files = $state.raw<readonly File[]>([]);
  const isEmpty = $derived(text.trim() === '' && files.length === 0);

  export function focus(): void {
    field.focus();
  }

  export function addFiles(added: Iterable<File>): void {
    files = [...files, ...added].slice(0, maximumAttachments);
    field.focus();
  }

  function remember() {
    drafts[chat.chatId] = text;
  }

  async function send() {
    await sendDraft(chat, { text, files, replyTo });
    text = '';
    files = [];
    replyTo = undefined;
    remember();
    await onsent();
  }

  async function submit(event?: SubmitEvent) {
    event?.preventDefault();
    if (isEmpty) return;
    await task.run(send);
    field.focus();
  }

  function handleKey(event: KeyboardEvent) {
    // While composing, Enter confirms a character, for example in Japanese.
    if (event.isComposing) return;
    // On-screen keyboards have no comfortable Shift+Enter, so there Enter starts a line.
    const hasKeyboard = matchMedia('(hover: hover)').matches;
    if (event.key === 'Enter' && !event.shiftKey && hasKeyboard) {
      event.preventDefault();
      void submit();
    } else if (event.key === 'ArrowUp' && text === '') {
      event.preventDefault();
      onleave();
    } else if (event.key === 'Escape') replyTo = undefined;
  }

  function paste(event: ClipboardEvent) {
    const pasted = event.clipboardData?.files;
    if (!pasted?.length) return;
    event.preventDefault();
    addFiles(pasted);
  }

  function pickFiles() {
    addFiles(picker.files ?? []);
    picker.value = '';
  }
</script>

<form onsubmit={submit}>
  <FailureMessage message={task.failure} />
  {#if replyTo}
    <div class="extra">
      <QuoteBlock authorName={replyTo.author?.name} text={previewText(replyTo)} />
      <IconButton icon="close" label="Cancel reply" onclick={() => (replyTo = undefined)} />
    </div>
  {/if}
  {#if files.length > 0}
    <ul aria-label="Files to send">
      {#each files as file (file)}
        <li class="extra">
          <span>{file.name}</span>
          <IconButton
            icon="close"
            label="Remove {file.name}"
            onclick={() => (files = files.filter((one) => one !== file))}
          />
        </li>
      {/each}
    </ul>
  {/if}
  <div class="field">
    <input type="file" multiple hidden bind:this={picker} onchange={pickFiles} />
    <IconButton
      icon="attach"
      label="Attach files"
      disabled={task.isRunning}
      onclick={() => picker.click()}
    />
    <textarea
      rows="1"
      dir="auto"
      aria-label="Message to {chat.title}"
      placeholder="Message"
      maxlength={maximumTextLength}
      readonly={task.isRunning}
      bind:value={text}
      bind:this={field}
      oninput={remember}
      onkeydown={handleKey}
      onpaste={paste}></textarea>
    <IconButton icon="send" label="Send" type="submit" disabled={isEmpty || task.isRunning} />
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 0.5rem;
    padding: 0.5rem;
    /* In line with the messages above it. */
    padding-inline: max(0.5rem, (100% - var(--conversation-width)) / 2);
    border-top: 1px solid var(--border);
    background: var(--raised);
  }

  .field,
  .extra {
    display: flex;
    gap: 0.25rem;
    align-items: end;
    min-width: 0;
  }

  .extra {
    align-items: center;
    justify-content: space-between;
    padding-inline-start: 0.5rem;
  }

  .extra span {
    overflow-wrap: anywhere;
  }

  ul {
    max-height: 9rem;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    list-style: none;
  }

  textarea {
    flex: 1;
    max-height: 10rem;
    resize: none;
    field-sizing: content;
  }
</style>
