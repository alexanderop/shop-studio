<script setup lang="ts">
const value = defineModel<string>()
</script>
<template><input v-model="value" class="grove-input" /></template>
<style scoped>
.grove-input {
  width: 100%;
  padding: var(--space-3);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--ink);
  font: inherit;
  box-sizing: border-box;
}
</style>
