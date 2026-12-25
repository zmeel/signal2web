<script lang="ts">
  import { encodeQR } from 'qr';

  let { text, label }: { text: string; label: string } = $props();

  const modules = $derived(encodeQR(text, 'raw'));
  const path = $derived(
    modules
      .flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : '')))
      .join('')
  );
</script>

<svg role="img" aria-label={label} viewBox="0 0 {modules.length} {modules.length}">
  <path d={path} />
</svg>

<style>
  /* Dark on light in both themes, because many cameras cannot read the opposite. */
  svg {
    width: min(16rem, 100%);
    border-radius: var(--radius);
    background: white;
    fill: black;
    shape-rendering: crispedges;
  }
</style>
