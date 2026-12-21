<script setup lang="ts">
import { computed, ref, onMounted } from 'vue'
import { Heart, ShoppingBasket, Plus, Minus, Search, X, ChevronDown, Leaf } from 'lucide-vue-next'
import ProductCard from './ProductCard.vue'
import Drink from './Drink.vue'
import { products, type Product } from './catalog'
import '@fontsource-variable/dm-sans'
import '@fontsource/fraunces/600.css'
import './shop.css'
const category = ref('All drinks'),
  page = ref('Shop'),
  sort = ref('Featured'),
  search = ref(''),
  searching = ref(false)
const inspecting = ref(false),
  selected = ref(0),
  saved = ref<number[]>([]),
  cart = ref<Record<number, number>>({}),
  basket = ref(false)
const count = computed(() => Object.values(cart.value).reduce((a, b) => a + b, 0))
const visible = computed(() =>
  products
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
const studio = new URLSearchParams(location.search).get('studio')
const generation = new URLSearchParams(location.search).get('generation')
function tell(data: object) {
  if (studio && parent !== window) parent.postMessage({ ...data, generation }, studio)
}
onMounted(() => tell({ type: 'ready' }))
window.addEventListener('message', (e) => {
  if (e.origin !== studio || e.source !== parent || e.data?.type !== 'inspect') return
  inspecting.value = e.data.on === true
  selected.value = Number(e.data.id) || 0
})
function choose(e: Event, p: Product) {
  if (!inspecting.value) return
  e.preventDefault()
  e.stopPropagation()
  selected.value = p.id
  tell({ type: 'select', id: p.id })
}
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
    <strong><Leaf :size="25" fill="#28744d" stroke="#154f37" /> grove</strong>
    <nav>
      <button
        v-for="item in ['Shop', 'Offers', 'Favorites']"
        :key="item"
        :class="{ active: page === item }"
        @click="navigate(item)"
      >
        {{ item }}
      </button>
    </nav>
    <button aria-label="Search products" @click="toggleSearch">
      <Search :size="19" />
    </button>
    <button class="basket" @click="basket = true">
      <ShoppingBasket :size="18" /> Cart <b>{{ count }}</b>
    </button>
  </header>
  <main>
    <input
      v-if="searching"
      v-model="search"
      autofocus
      placeholder="Search drinks…"
      aria-label="Search drinks"
    />
    <section class="hero">
      <div>
        <span>THE GROVE MARKET</span>
        <h1>Drinks &amp; more</h1>
        <p>From craft brews to fresh, fruity fizz.</p>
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
      <button
        v-for="item in ['All drinks', 'Beer', 'Wine', 'Soft drinks', 'Water']"
        :key="item"
        :class="{ chosen: category === item }"
        @click="category = item"
      >
        {{ item }}
      </button>
      <label
        >{{ sort }}<ChevronDown :size="14" /><select v-model="sort" aria-label="Sort products">
          <option>Featured</option>
          <option>Low price</option>
          <option>High price</option>
        </select></label
      >
    </div>
    <div class="grid" :class="{ inspecting }">
      <article
        v-for="p in visible"
        :key="p.id"
        :data-product="p.id"
        :class="{ selected: p.id === selected }"
        :tabindex="inspecting ? 0 : undefined"
        @click.capture="choose($event, p)"
        @keydown.enter="choose($event, p)"
      >
        <div class="image" :style="{ background: p.bg }">
          <Drink :p="p" /><span v-if="p.old">−{{ Math.round(100 * (1 - p.price / p.old)) }}%</span>
          <button
            :aria-label="'Save ' + p.name"
            :aria-pressed="saved.includes(p.id)"
            @click="saved = saved.includes(p.id) ? saved.filter((id) => id !== p.id) : [...saved, p.id]"
          >
            <Heart :size="16" :fill="saved.includes(p.id) ? '#e06954' : 'none'" />
          </button>
        </div>
        <ProductCard :product="p" />
        <button class="add" :aria-label="'Add ' + p.name" @click="change(p.id, 1)">
          <Plus :size="19" />
        </button>
      </article>
    </div>
    <p v-if="!visible.length">No drinks here yet. Try another category or save a favorite.</p>
  </main>
  <div v-if="basket" class="shade" @click.self="basket = false">
    <aside>
      <button style="float: right" aria-label="Close cart" @click="basket = false"><X /></button>
      <h2>Your cart</h2>
      <p v-if="!count">Your cart is empty.</p>
      <div v-for="p in products.filter((p) => cart[p.id])" :key="p.id">
        {{ p.name }}
        <button :aria-label="'Remove ' + p.name" @click="change(p.id, -1)"><Minus :size="16" /></button
        >{{ cart[p.id]
        }}<button :aria-label="'More ' + p.name" @click="change(p.id, 1)"><Plus :size="16" /></button>
      </div>
      <p>Total €{{ products.reduce((a, p) => a + p.price * (cart[p.id] || 0), 0).toFixed(2) }}</p>
    </aside>
  </div>
</template>
