<script lang="ts">
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props extends HTMLButtonAttributes {
    icon: IconName;
    label: string;
  }

  let { icon, label, ...rest }: Props = $props();
</script>

<button type="button" class="quiet" aria-label={label} title={label} {...rest}>
  <Icon name={icon} />
</button>

<style>
  button {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.75rem;
    padding: 0;
    color: var(--text-muted);
  }
</style>
