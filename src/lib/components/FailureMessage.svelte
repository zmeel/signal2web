<script lang="ts">
  let { message }: { message: string } = $props();
</script>

<!-- The alert role makes screen readers announce the text as soon as it appears. -->
<p role="alert" class={{ empty: !message }}>{message}</p>

<style>
  p {
    color: var(--danger);
  }

  .empty {
    display: none;
  }
</style>
