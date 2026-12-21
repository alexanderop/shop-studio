<script setup lang="ts">
import { ref } from 'vue'
import { Star, X } from 'lucide-vue-next'
const props = defineProps<{ id: number; name: string; score: number | null; reviews: number }>()
const emit = defineEmits<{ saved: [] }>()
const dialog = ref<HTMLDialogElement>(),
  stars = ref(0),
  comment = ref(''),
  busy = ref(false),
  error = ref(''),
  loading = ref(false)
const rows = ref<{ id: number; stars: number; comment: string }[]>([])
const endpoint = '/api/products/' + props.id + '/reviews'
async function open() {
  dialog.value?.showModal()
  error.value = ''
  loading.value = true
  try {
    const result = await fetch(endpoint)
    if (!result.ok) throw Error()
    rows.value = await result.json()
  } catch {
    error.value = 'Couldn’t load reviews. Try opening this again.'
  } finally {
    loading.value = false
  }
}
async function submit() {
  if (!stars.value || busy.value) return
  busy.value = true
  try {
    const result = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stars: stars.value, comment: comment.value }),
    })
    if (!result.ok) throw Error()
    stars.value = 0
    comment.value = ''
    emit('saved')
    dialog.value?.close()
  } catch {
    error.value = 'Couldn’t save your review. Please try again.'
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <button class="rating" :aria-label="'Reviews for ' + name" @click="open">
    <Star :size="14" :fill="score ? '#f7b33b' : 'none'" />{{
      score ? score.toFixed(1) + ' (' + reviews + ')' : 'Rate this'
    }}
  </button>
  <dialog ref="dialog" :aria-label="'Review ' + name">
    <button style="float: right" aria-label="Close reviews" @click="dialog?.close()">
      <X :size="18" />
    </button>
    <h2>{{ name }}</h2>
    <p>Your rating</p>
    <button
      v-for="i in 5"
      :key="i"
      :aria-pressed="i === stars"
      :aria-label="i + ' stars'"
      @click="stars = i"
    >
      <Star :size="26" color="#d58c0a" :fill="stars >= i ? '#ffbf43' : 'none'" />
    </button>
    <textarea
      v-model="comment"
      maxlength="400"
      aria-label="Your review"
      placeholder="What did you think? (optional)"
    ></textarea>
    <button class="submit" :disabled="!stars || busy" @click="submit">
      {{ busy ? 'Posting…' : 'Post review' }}
    </button>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="loading">Loading reviews…</p>
    <section v-for="row in rows" :key="row.id">
      <b>{{ '★'.repeat(row.stars) }}</b> {{ row.comment }}
    </section>
  </dialog>
</template>
<style scoped>
.rating {
  font-size: 12px;
  color: #516453;
  padding: 5px 0;
  gap: 4px;
}
dialog {
  border: 0;
  border-radius: 20px;
  padding: 24px;
  width: min(380px, 92vw);
  color: #144832;
}
dialog::backdrop {
  background: #102e2166;
}
h2 {
  font: 600 24px Fraunces;
  margin: 0;
}
textarea {
  width: 100%;
  margin: 16px 0;
  padding: 12px;
  font: inherit;
  border: 1px solid #d5ded8;
  border-radius: 10px;
  resize: vertical;
  min-height: 75px;
}
.submit {
  background: #154f37;
  color: white;
  padding: 11px;
  width: 100%;
  border-radius: 8px;
}
.submit:disabled {
  opacity: 0.5;
}
section {
  border-top: 1px solid #eee;
  margin-top: 16px;
  padding-top: 12px;
  overflow-wrap: anywhere;
}
b {
  color: #ad7000;
}
</style>
