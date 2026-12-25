<script lang="ts">
  let { name, address }: { name: string; address: string } = $props();

  const words = $derived(name.match(/[\p{L}\p{N}]+/gu) ?? ['?']);
  const initials = $derived(words.slice(0, 2).map((word) => [...word][0]));
  /** Always the same colour for the same contact, also when their name changes. */
  const colour = $derived([...address].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % 6);
</script>

<!-- Decoration: the name is always written next to it. -->
<span class="avatar" data-colour={colour} aria-hidden="true">{initials.join('')}</span>

<style>
  .avatar {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    background: light-dark(#dbe7e4, #2c4a45);
    color: light-dark(#1d4c44, #c9ece4);
    font-weight: 600;
    text-transform: uppercase;
  }

  [data-colour='1'] {
    background: light-dark(#e6e1f3, #40385c);
    color: light-dark(#46367a, #ddd3fa);
  }

  [data-colour='2'] {
    background: light-dark(#f6e3d7, #573d2c);
    color: light-dark(#7a3d16, #fadcc7);
  }

  [data-colour='3'] {
    background: light-dark(#dce7f5, #2d425c);
    color: light-dark(#24497a, #cfe2fb);
  }

  [data-colour='4'] {
    background: light-dark(#f5dee6, #5a3141);
    color: light-dark(#7d2947, #fbd3e0);
  }

  [data-colour='5'] {
    background: light-dark(#ece8cf, #494525);
    color: light-dark(#5a510f, #eee6b0);
  }

  /* These styles have only a few colours. */
  :global(
      :root:is([data-theme^='terminal'], [data-theme='home-computer'], [data-theme='field-guide'])
    )
    .avatar {
    border: 1px solid var(--control-border);
    background: none;
    color: var(--text);
  }
</style>
