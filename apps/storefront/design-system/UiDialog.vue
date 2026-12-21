<script setup lang="ts">
import { ref } from 'vue'
const el = ref<HTMLDialogElement>()
defineExpose({ showModal: () => el.value?.showModal(), close: () => el.value?.close() })
</script>
<template>
  <dialog ref="el"><slot /></dialog>
</template>
<style scoped>
dialog {
  border: none;
  border-radius: var(--radius);
  background: var(--surface);
  color: var(--ink);
  padding: var(--space-6);
  width: min(380px, 90vw);
  box-sizing: border-box;
}
dialog::backdrop {
  background: color-mix(in srgb, var(--ink) 45%, transparent);
}
</style>
