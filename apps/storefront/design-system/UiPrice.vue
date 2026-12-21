<script setup lang="ts">
defineProps<{ amount: number; old?: number }>()
</script>
<template>
  <div class="price">
    €{{ amount.toFixed(2) }} <s v-if="old">€{{ old.toFixed(2) }}</s>
  </div>
</template>
<style scoped>
.price {
  font-weight: 700;
  font-size: 1.14em;
  color: var(--ink);
}
s {
  font-size: 0.78em;
  color: var(--muted);
  font-weight: 400;
}
</style>
