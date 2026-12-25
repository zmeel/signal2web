<script lang="ts">
  let { link }: { link: string } = $props();

  let isCopied = $state(false);

  async function copy() {
    await navigator.clipboard.writeText(link);
    isCopied = true;
  }
</script>

<div role="status" class={{ card: link }}>
  {#if link}
    <div class="stack">
      <p>
        Send this link to the user over a channel you trust. It works once, for three days, and is
        shown only now.
      </p>
      <code data-testid="invite-link">{link}</code>
      <button onclick={copy}>{isCopied ? 'Copied' : 'Copy link'}</button>
    </div>
  {/if}
</div>

<style>
  div[role='status'] {
    width: 100%;
  }

  code {
    overflow-wrap: anywhere;
  }
</style>
