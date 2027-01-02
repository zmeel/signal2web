<script module lang="ts">
  /** Simple outlines on a grid of 24 by 24. */
  const shapes = {
    archive: 'M3 5h18v4H3zM5 9v10h14V9M10 13h4',
    attach:
      'M20 11.5 11.5 20a5.5 5.5 0 0 1-7.8-7.8l8.6-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.5a1.8 1.8 0 0 1-2.6-2.6l7.9-7.8',
    next: 'm9 5 7 7-7 7',
    previous: 'm15 5-7 7 7 7',
    back: 'M19 12H5m6-6-6 6 6 6',
    close: 'M6 6l12 12M18 6 6 18',
    delete: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
    keyboard: 'M3 6h18v12H3zM7 10h.01M12 10h.01M17 10h.01M8 14h8',
    media: 'M3 5h18v14H3zM3 16l5-5 4.5 4.5 3-3 5.5 5M15.5 9h.01',
    new: 'M12 5v14M5 12h14',
    pin: 'M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v6',
    react: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01',
    received: 'm2 13 4.5 4.5L15 8M11 16.5l1 1L21.5 8',
    reply: 'M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6',
    restore: 'M3 5h18v4H3zM5 9v10h14V9M12 17v-5m-2.5 2.2L12 11.7l2.5 2.5',
    select: 'M4 4h16v16H4zM8 12l3 3 5-6',
    send: 'M4 12 20 4l-5 16-3.5-6.5zM11.5 13.5 20 4',
    sent: 'm5 13 4.5 4.5L19 8',
    timer: 'M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 9v4l2.5 2M9 2h6',
    play: 'M8 5v14l11-7z',
    unpin: 'M9 4h6M10 4v6l-3 4h10l-3-4V4M12 14v6M4 4l16 16'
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
