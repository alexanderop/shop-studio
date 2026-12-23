<script setup lang="ts">
import { computed } from 'vue'
import { UiPrice } from './design-system'
import type { Product } from './catalog'
const props = defineProps<{ product: Product }>()

// price holds the current (sale) price for offers, so the unit price follows it
const perLitre = computed(() => {
  const match = /^([\d.,]+)\s*(ml|cl|l)$/i.exec(props.product.volume.trim())
  if (!match) return null
  const value = Number(match[1].replace(',', '.'))
  const unit = match[2].toLowerCase()
  const litres = unit === 'ml' ? value / 1000 : unit === 'cl' ? value / 100 : value
  if (!litres) return null
  return (props.product.price / litres).toFixed(2)
})
</script>

<template>
  <div class="details">
    <small>{{ product.brand }} · {{ product.volume }}</small>
    <h3>{{ product.name }}</h3>
    <UiPrice :amount="product.price" :old="product.old"/>
    <small v-if="perLitre" class="unit-price">€{{ perLitre }} / L</small>
  </div>
</template>

<style scoped>
.details { display: grid; gap: var(--space-1); padding: var(--space-3) 0 var(--space-1); overflow-wrap: anywhere; }
.details > :last-child { margin-right: 32px; }
small { color: var(--muted); font-size: 12px; }
h3 { font-size: 15px; font-weight: 650; color: var(--ink); margin: 0; text-transform: none; }
.price { margin-top: var(--space-1); }
</style>
