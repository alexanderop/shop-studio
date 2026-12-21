<script setup lang="ts">
import { UiPrice } from './design-system'
import type { Product } from './catalog'
defineProps<{ product: Product }>()
</script>

<template>
  <div class="details">
    <small>{{ product.brand }} · {{ product.volume }}</small>
    <h3>{{ product.name }}</h3>
    <UiPrice :amount="product.price" :old="product.old"/>
  </div>
</template>

<style scoped>
.details { display: grid; gap: var(--space-1); padding: var(--space-3) 0 var(--space-1); overflow-wrap: anywhere; }
.details > :last-child { margin-right: 32px; }
small { color: var(--muted); font-size: 12px; }
h3 { font-size: 15px; font-weight: 650; color: var(--ink); margin: 0; text-transform: none; }
.price { margin-top: var(--space-1); }
</style>
