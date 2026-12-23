<script setup lang="ts">
import { computed, ref } from 'vue'
import { Heart, ShoppingBasket, Plus, Minus, Search, X, ChevronDown, Leaf, Sparkles } from 'lucide-vue-next'
import ProductCard from './ProductCard.vue'
import Drink from './Drink.vue'
import type { Product } from './catalog'
import Reviews from './Reviews.vue'
const products = ref<(Product & { score: number | null; reviews: number })[]>([])
const loading = ref(false),
  failed = ref(false)
async function load() {
  loading.value = true
  failed.value = false
  try {
    const response = await fetch('/api/products')
    if (!response.ok) throw Error()
    products.value = await response.json()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
void load()
import { UiButton, UiBadge, UiCard, UiInput } from './design-system'
import './shop.css'
const category = ref('All drinks'),
  page = ref('Shop'),
  sort = ref('Featured'),
  search = ref(''),
  searching = ref(false)
const saved = ref<number[]>([]),
  cart = ref<Record<number, number>>({}),
  basket = ref(false)
const count = computed(() => Object.values(cart.value).reduce((a, b) => a + b, 0))
const visible = computed(() =>
  products.value
    .filter(
      (p) =>
        (category.value === 'All drinks' || p.category === category.value) &&
        (page.value === 'Shop' || (page.value === 'Offers' ? p.old : saved.value.includes(p.id))) &&
        (p.name + ' ' + p.brand).toLowerCase().includes(search.value.toLowerCase()),
    )
    .sort((a, b) =>
      sort.value === 'Featured' ? 0 : (a.price - b.price) * (sort.value === 'Low price' ? 1 : -1),
    ),
)
function change(id: number, by: number) {
  cart.value[id] = Math.max(0, (cart.value[id] || 0) + by)
}
function navigate(item: string) {
  page.value = item
  category.value = 'All drinks'
}
function toggleSearch() {
  searching.value = !searching.value
  search.value = ''
}
</script>
<template>
  <header>
    <strong><Leaf :size="25" fill="var(--brand)" stroke="var(--brand)" /> grove</strong>
    <nav>
      <UiButton
        variant="plain"
        v-for="item in ['Shop', 'Offers', 'Favorites']"
        :key="item"
        :class="{ active: page === item }"
        @click="navigate(item)"
      >
        {{ item }}
      </UiButton>
    </nav>
    <UiButton variant="plain" aria-label="Search products" @click="toggleSearch">
      <Search :size="19" />
    </UiButton>
    <UiButton class="basket" @click="basket = true">
      <ShoppingBasket :size="18" /> Cart <b>{{ count }}</b>
    </UiButton>
  </header>
  <main>
    <UiInput
      v-if="searching"
      v-model="search"
      autofocus
      placeholder="Search drinks…"
      aria-label="Search drinks"
    />
    <section class="hero">
      <div>
        <span class="kicker"><Sparkles :size="12" aria-hidden="true" /> THE GROVE MARKET</span>
        <h1>Sips &amp; smiles <span class="uwu" aria-hidden="true">uwu</span></h1>
        <p>Craft brews and fruity fizz, picked with lots of love ♡</p>
      </div>
      <svg viewBox="0 0 360 160" aria-hidden="true">
        <defs>
          <g id="leaf">
            <path fill="#266745" d="M0 0Q27-62 104-31Q73 19 0 0" />
            <path stroke="#b3bf68" d="M0 0Q45-23 89-29" fill="none" />
          </g>
          <g id="slice">
            <circle r="71" fill="#ef7228" />
            <circle r="66" fill="#fff1bc" />
            <path
              v-for="i in 10"
              :key="i"
              :transform="'rotate(' + 36 * i + ')'"
              d="M-1 -8L-16 -57Q-1 -65 16 -57L2 -8Z"
              :fill="i % 2 ? '#ff8e27' : '#ffae25'"
            />
            <path
              v-for="i in 10"
              :key="i"
              :transform="'rotate(' + 36 * i + ')'"
              d="M1 -37l-2 -12"
              stroke="#ffcc65"
              stroke-width="2"
            />
          </g>
        </defs>
        <use href="#leaf" transform="translate(200 118) rotate(-95)" />
        <use href="#leaf" transform="translate(232 92) rotate(-22)" />
        <use href="#leaf" transform="translate(90 117) rotate(222) scale(.8)" />
        <circle cx="142" cy="111" r="66" fill="#fcb421" />
        <path d="M105 60q-10 -25-63-22 8 39 63 22" fill="#45804c" />
        <path stroke="#285938" stroke-width="4" d="M106 63l-9-24" />
        <use href="#slice" transform="translate(239 119) rotate(9)" />
        <use href="#leaf" transform="translate(304 124) rotate(-12)" />
        <use href="#leaf" transform="translate(107 154) rotate(204) scale(.92)" />
        <g fill="#ffdb74">
          <circle
            v-for="i in 18"
            :key="i"
            :cx="106 + ((i * 23) % 67)"
            :cy="77 + ((i * 31) % 49)"
            r="1.7"
          />
        </g>
        <path
          v-for="(at, i) in ['36 84', '171 23', '326 49']"
          :key="i"
          :transform="'translate(' + at + ')'"
          d="M0-10Q1 0 9 0Q1 1 0 10Q-1 1-9 0Q-1-1 0-10"
          fill="#d79920"
        />
      </svg>
    </section>
    <div class="filters">
      <UiButton
        variant="plain"
        v-for="item in ['All drinks', 'Beer', 'Wine', 'Soft drinks', 'Water']"
        :key="item"
        :class="{ chosen: category === item }"
        @click="category = item"
      >
        {{ item }}
      </UiButton>
      <label
        >{{ sort }}<ChevronDown :size="14" /><select v-model="sort" aria-label="Sort products">
          <option>Featured</option>
          <option>Low price</option>
          <option>High price</option>
        </select></label
      >
    </div>
    <div class="grid">
      <UiCard v-for="p in visible" :key="p.id" :data-product="p.id" class="cute">
        <div class="image" :style="{ background: p.bg }">
          <Sparkles class="twinkle" :size="18" aria-hidden="true" />
          <Drink :p="p" /><UiBadge variant="discount" class="sale" v-if="p.old"
            >✨ −{{ Math.round(100 * (1 - p.price / p.old)) }}%</UiBadge
          >
          <UiButton
            variant="plain"
            :aria-label="'Save ' + p.name"
            :aria-pressed="saved.includes(p.id)"
            @click="saved = saved.includes(p.id) ? saved.filter((id) => id !== p.id) : [...saved, p.id]"
          >
            <Heart :size="16" :fill="saved.includes(p.id) ? 'var(--danger)' : 'none'" />
          </UiButton>
        </div>
        <ProductCard :product="p" /><Reviews
          :id="p.id"
          :name="p.name"
          :score="p.score"
          :reviews="p.reviews"
          @saved="load"
        />
        <UiButton variant="plain" class="add" :aria-label="'Add ' + p.name" @click="change(p.id, 1)">
          <Plus :size="19" />
        </UiButton>
      </UiCard>
    </div>
    <p v-if="failed" role="alert">
      Oopsie, the drinks got shy and didn’t load (｡•́︿•̀｡)
      <UiButton variant="plain" @click="load">Try again</UiButton>
    </p>
    <p v-else-if="loading && !products.length">Pouring your drinks… ✨</p>
    <p v-else-if="!visible.length">
      Nothing here yet, uwu. Try another category or heart a favorite ♡
    </p>
  </main>
  <div v-if="basket" class="shade" @click.self="basket = false">
    <aside>
      <UiButton variant="plain" class="close" aria-label="Close cart" @click="basket = false"
        ><X
      /></UiButton>
      <h2>Your cart</h2>
      <p v-if="!count">Your cart is empty and a little lonely (´• ω •`)</p>
      <div v-for="p in products.filter((p) => cart[p.id])" :key="p.id">
        {{ p.name }}
        <UiButton variant="plain" :aria-label="'Remove ' + p.name" @click="change(p.id, -1)"
          ><Minus :size="16" /></UiButton
        >{{ cart[p.id]
        }}<UiButton variant="plain" :aria-label="'More ' + p.name" @click="change(p.id, 1)"
          ><Plus :size="16"
        /></UiButton>
      </div>
      <p>Total €{{ products.reduce((a, p) => a + p.price * (cart[p.id] || 0), 0).toFixed(2) }}</p>
    </aside>
  </div>
</template>
