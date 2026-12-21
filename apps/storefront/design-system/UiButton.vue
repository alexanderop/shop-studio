<script setup lang="ts">
withDefaults(defineProps<{ variant?: 'primary' | 'soft' | 'plain' }>(), { variant: 'primary' })
</script>
<template>
  <button type="button" class="grove-action" :data-variant="variant"><slot /></button>
</template>
<style>
:where(.grove-action) {
  font: inherit;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  background: none;
  border: 0;
  color: inherit;
  padding: 5px;
}
.grove-action:not([data-variant='plain']) {
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius);
  background: var(--brand);
  color: var(--on-brand);
  font-weight: 600;
}
.grove-action[data-variant='soft'] {
  background: var(--soft);
  color: var(--brand);
}
.grove-action:hover {
  opacity: 0.82;
}
.grove-action:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
