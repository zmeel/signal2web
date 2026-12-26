<script lang="ts">
  import { onMount } from 'svelte';
  import { currentTheme, setTheme } from '#lib/client/theme.ts';
  import { themes, type Theme } from '#lib/shared/theme.ts';

  const labels: Record<Theme, string> = {
    system: 'Same as this device',
    light: 'Light',
    dark: 'Dark',
    'terminal-green': 'Terminal, green',
    'terminal-amber': 'Terminal, amber',
    'terminal-white': 'Terminal, white',
    'home-computer': 'Blue home computer',
    'field-guide': 'Field guide',
    'field-glass': 'Field glass',
    'liquid-glass': 'Liquid Glass'
  };

  let theme = $state<Theme>('system');

  // Only the browser knows the choice; the server passes it on without looking.
  onMount(() => {
    theme = currentTheme();
  });
</script>

<section class="card stack" aria-labelledby="theme-title">
  <h2 id="theme-title">Appearance</h2>
  <label>
    Style on this device
    <select bind:value={theme} onchange={() => setTheme(theme)}>
      {#each themes as option (option)}<option value={option}>{labels[option]}</option>{/each}
    </select>
  </label>
</section>
