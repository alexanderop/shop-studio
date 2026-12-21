<script setup lang="ts">
import { computed } from 'vue'
import { ArrowUpRight, Check, MessageSquareText, RotateCw, Sparkles } from 'lucide-vue-next'
import type { Command, Proposal } from '../../packages/core/proposal'
const props = defineProps<{ state: Proposal; unsent: boolean; issue: string; disabled: boolean }>()
const emit = defineEmits<{ act: [action: Command['action'], value?: string] }>()
const review = computed(() => props.state.review ?? { state: 'waiting' as const, feedback: [] })
const copy = {
  waiting: ['With your developer', 'They read the code and try it out. Nothing is live yet.'],
  feedback: [
    'Your developer replied',
    'Let Claude work on it, or mark it as done if there is nothing to change.',
  ],
  approved: ['Approved', 'Your developer still has to add it to the shop.'],
  developer: [
    'A developer is finishing this',
    'They changed the code themselves, so it can no longer be edited here. Start a new change for anything else.',
  ],
  merged: ['Accepted', 'It is part of the shop’s code and goes live with the next release.'],
  closed: ['Not going ahead', 'Your developer closed this without adding it to the shop.'],
}
const steps = computed(() => {
  const { state } = review.value
  return [
    { name: 'Sent', done: true },
    { name: 'In review', done: ['approved', 'merged', 'closed'].includes(state) },
    { name: state === 'closed' ? 'Closed' : 'Accepted', done: ['merged', 'closed'].includes(state) },
  ]
})
const current = computed(() => steps.value.findIndex((step) => !step.done))
const over = computed(() => ['merged', 'closed'].includes(review.value.state))
</script>
<template>
  <section class="handoff" :class="review.state" aria-label="Developer review">
    <ol>
      <li
        v-for="(step, i) in steps"
        :key="step.name"
        :class="{ past: step.done, now: i === current }"
        :aria-current="i === current ? 'step' : undefined"
      >
        <i><Check v-if="step.done" :size="11" /></i>{{ step.name }}
      </li>
    </ol>
    <strong role="status">{{ copy[review.state][0] }}</strong>
    <p>{{ copy[review.state][1] }}</p>
    <ul v-if="!over && review.feedback.length" aria-label="Developer feedback">
      <li v-for="item in review.feedback" :key="item.id">
        <MessageSquareText :size="15" />
        <div>
          <small>{{ item.author }}</small>
          <span>{{ item.text }}</span>
        </div>
        <button
          v-if="review.state !== 'developer'"
          :disabled="disabled"
          :aria-label="'Mark as done: ' + item.text.slice(0, 60)"
          title="Mark as done"
          @click="emit('act', 'dismiss', item.id)"
        >
          <Check :size="15" />
        </button>
      </li>
    </ul>
    <p v-if="unsent">Your latest changes have not been sent yet.</p>
    <p v-if="issue" class="err">{{ issue }}</p>
    <div class="actions">
      <button
        v-if="review.state === 'feedback' && !unsent"
        class="primary"
        :disabled="disabled"
        @click="emit('act', 'fix')"
      >
        <Sparkles :size="15" />Let Claude fix it
      </button>
      <a :href="state.pr" target="_blank" rel="noopener">Open on GitHub<ArrowUpRight :size="14" /></a>
      <button
        v-if="!over"
        :disabled="disabled"
        aria-label="Check for a reply"
        title="Check for a reply"
        @click="emit('act', 'refresh')"
      >
        <RotateCw :size="14" />
      </button>
    </div>
  </section>
</template>
<style scoped>
.handoff {
  border: 1px solid #ddd3f7;
  border-radius: 14px;
  padding: 14px;
  margin: 14px 0;
  background: #fbfaff;
  --accent: #6744cf;
}
.approved,
.merged {
  --accent: #1d7a55;
  background: #f5fcf8;
  border-color: #cdebdc;
}
.closed {
  --accent: #6d6d79;
  background: #fafafc;
  border-color: var(--line);
}
ol {
  display: flex;
  gap: 6px;
  list-style: none;
  padding: 0;
  margin: 0 0 14px;
}
ol li {
  flex: 1;
  font-size: 11px;
  color: var(--muted);
  border-top: 3px solid #e4e1ee;
  padding-top: 7px;
  display: flex;
  align-items: center;
  gap: 4px;
  height: 26px;
}
ol i {
  display: contents;
  color: var(--accent);
}
ol .past,
ol .now {
  border-color: var(--accent);
  color: #2e2e36;
}
ol .now {
  border-top-style: dashed;
  font-weight: 600;
}
strong {
  font-size: 14px;
  color: var(--accent);
}
p {
  font-size: 13px;
  margin: 4px 0 12px;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0 0 12px;
}
ul li {
  display: flex;
  gap: 9px;
  align-items: flex-start;
  background: white;
  border: 1px solid var(--line);
  border-radius: 11px;
  padding: 10px;
  margin-bottom: 6px;
}
ul li > svg {
  flex: none;
  margin-top: 2px;
  color: var(--accent);
}
ul div {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  line-height: 1.5;
  max-height: 160px;
  overflow: auto;
}
small {
  display: block;
  font-size: 11px;
  color: var(--muted);
}
.actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.actions .primary {
  padding: 9px 13px;
}
.actions a {
  text-decoration: none;
  font-size: 12px;
}
</style>
