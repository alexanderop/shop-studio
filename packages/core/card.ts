import { Schema as S } from 'effect'
const fields = ['brand', 'volume', 'origin', 'name', 'price', 'age'] as const
const color = S.String.check(S.isPattern(/^#[0-9a-fA-F]{6}$/))
const size = S.Int.check(S.isBetween({ minimum: 10, maximum: 24 }))
export const Layout = S.Struct({
  order: S.Array(S.Literals(fields)),
  ageLabel: S.String.check(S.isPattern(/^[\p{L}0-9 .:!+·–-]{0,32}$/u)),
  ageColor: color,
  ageBackground: color,
  ageSize: size,
  priceColor: color,
  priceSize: size,
  nameColor: color,
  nameSize: size,
  gap: S.Int.check(S.isBetween({ minimum: 2, maximum: 16 })),
  uppercase: S.Boolean,
  showDiscount: S.Boolean,
  favorites: S.optionalKey(S.Boolean),
})
export type Layout = typeof Layout.Type
export const initial: Layout = {
  order: ['brand', 'volume', 'name', 'price'],
  ageLabel: 'Age ',
  ageColor: '#8a420b',
  ageBackground: '#fff0cd',
  ageSize: 12,
  priceColor: '#1b2c21',
  priceSize: 16,
  nameColor: '#1b2c21',
  nameSize: 15,
  gap: 5,
  uppercase: false,
  showDiscount: true,
  favorites: true,
}
export function decodeLayout(input: unknown) {
  const layout = S.decodeUnknownSync(Layout)(input)
  if (
    !layout.order.includes('price') ||
    !layout.order.includes('name') ||
    new Set(layout.order).size !== layout.order.length
  )
    throw Error('Product names and prices are required. Each field can appear once.')
  return layout
}
export function renderCard(l: Layout) {
  const parts = {
    brand: '{{ product.brand }}',
    volume: '{{ product.volume }}',
    origin: '{{ product.origin }}',
    name: '<h3>{{ product.name }}</h3>',
    price:
      '<div class="price">€{{ product.price.toFixed(2) }}' +
      (l.showDiscount ? ' <s v-if="product.old">€{{ product.old.toFixed(2) }}</s>' : '') +
      '</div>',
    age: '<span v-if="product.age" class="age">' + l.ageLabel + '{{ product.age }}</span>',
  }
  const rows: string[] = []
  let meta: string[] = []
  function flush() {
    if (meta.length) rows.push('<small>' + meta.join(' · ') + '</small>')
    meta = []
  }
  for (const field of l.order) {
    if (['brand', 'volume', 'origin'].includes(field)) meta.push(parts[field])
    else {
      flush()
      rows.push(parts[field])
    }
  }
  flush()
  return `<script setup lang="ts">
import type { Product } from './catalog'
defineProps<{ product: Product }>()
</script>

<template>
  <div class="details">
    ${rows.join('\n    ')}
  </div>
</template>

<style scoped>
.details { display: grid; gap: ${l.gap}px; padding: 14px 0 6px; overflow-wrap: anywhere; }
.details > :last-child { margin-right: 32px; }
small { color: #70766e; font-size: 12px; }
h3 { font-size: ${l.nameSize}px; font-weight: 650; color: ${l.nameColor}; margin: 0; text-transform: ${l.uppercase ? 'uppercase' : 'none'}; }
.price { margin-top: 5px; font-weight: 700; font-size: ${l.priceSize}px; color: ${l.priceColor}; }
s { color: #777; font-weight: 400; font-size: 12px; }${
    l.order.includes('age')
      ? `
.age { justify-self: start; font-size: ${l.ageSize}px; font-weight: 650; color: ${l.ageColor}; background: ${l.ageBackground}; border-radius: 6px; padding: 4px 7px; }`
      : ''
  }
</style>
`
}
