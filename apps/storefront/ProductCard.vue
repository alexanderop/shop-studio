<script setup lang="ts">
import type { Product } from './catalog'
defineProps<{ product: Product }>()
</script>

<template>
  <div class="details">
    <small>{{ product.brand }} · {{ product.volume }}</small>
    <h3>{{ product.name }}</h3>
    <div class="price">€{{ product.price.toFixed(2) }} <s v-if="product.old">€{{ product.old.toFixed(2) }}</s></div>
  </div>
</template>

<style scoped>
.details { display: grid; gap: 5px; padding: 14px 0 6px; overflow-wrap: anywhere; }
.details > :last-child { margin-right: 32px; }
small { color: #70766e; font-size: 12px; }
h3 { font-size: 15px; font-weight: 650; color: #1b2c21; margin: 0; text-transform: none; }
.price { margin-top: 5px; font-weight: 700; font-size: 16px; color: #1b2c21; }
s { color: #777; font-weight: 400; font-size: 12px; }
</style>
