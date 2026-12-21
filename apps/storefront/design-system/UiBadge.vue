<script setup lang="ts">
defineProps<{ variant?: 'default' | 'warning' | 'discount' | 'danger' | 'success' }>()
</script>
<template>
  <span class="grove-badge" :data-variant="variant"><slot /></span>
</template>
<style scoped>
.grove-badge {
  display: inline-flex;
  width: fit-content;
  padding: var(--space-1) var(--space-2);
  background: var(--soft);
  color: var(--brand);
  border-radius: calc(var(--radius) / 2);
  font-size: 0.82em;
  font-weight: 700;
}
[data-variant='warning'] {
  background: var(--banner);
  color: var(--warning);
}
[data-variant='discount'],
[data-variant='danger'] {
  background: var(--surface);
  color: var(--danger);
}
[data-variant='success'] {
  background: var(--brand);
  color: var(--on-brand);
}
</style>
