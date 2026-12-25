<script module lang="ts">
  /** Simple outlines on a grid of 24 by 24. */
  const shapes = {
    attach:
      'M20 11.5 11.5 20a5.5 5.5 0 0 1-7.8-7.8l8.6-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.5a1.8 1.8 0 0 1-2.6-2.6l7.9-7.8',
    back: 'M19 12H5m6-6-6 6 6 6',
    close: 'M6 6l12 12M18 6 6 18',
    keyboard: 'M3 6h18v12H3zM7 10h.01M12 10h.01M17 10h.01M8 14h8',
    react: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
    reply: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6',
    send: 'M4 12 20 4l-5 16-3.5-6.5zM11.5 13.5 20 4'
  } as const;

  export type IconName = keyof typeof shapes;
</script>

<script lang="ts">
  let { name }: { name: IconName } = $props();
</script>

<!-- Decoration: every button with an icon has its own label. -->
<svg viewBox="0 0 24 24" aria-hidden="true"><path d={shapes[name]} /></svg>

<style>
  svg {
    display: block;
    width: 1.35rem;
    height: 1.35rem;
    fill: none;
    stroke: currentcolor;
    stroke-width: 1.8;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
