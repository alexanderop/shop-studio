<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Database, Layers, Plus, Send, Server, X } from 'lucide-vue-next'
import type { Command, Proposal } from '../../packages/core/proposal'
import type { Brief, Fact, Handoff } from '../../packages/core/handoff'
const props = defineProps<{
  state: Proposal
  shots: string[]
  patch: string
  files: string[]
  facts: Fact[]
  handoff?: Handoff
  repo: string
  disabled: boolean
}>()
const emit = defineEmits<{ act: [action: Command['action'], value?: string] }>()
const request = props.state.messages.find((m) => m.role === 'user')?.text ?? ''
const title = ref(
  (props.state.pr && props.state.brief?.title) || (props.handoff?.title ?? request.slice(0, 80)),
)
const criteria = ref([...(props.handoff?.criteria ?? props.state.brief?.criteria ?? [''])])
const filled = computed(() => criteria.value.map((c) => c.trim()).filter((c) => c.length > 2))
const after = ref(true)
const width = ref<1440 | 390>(1440)
const checked = computed(
  () => !!props.shots.length && props.state.verified === props.state.head && !!props.state.checks.length,
)
const sent = computed(() => props.state.head === props.state.sent)
const over = computed(() => ['developer', 'merged', 'closed'].includes(props.state.review?.state ?? ''))
const notes = {
  data: {
    icon: Database,
    text: 'Changes how the shop stores data. Your developer checks this closely.',
  },
  server: { icon: Server, text: 'Changes what happens behind the page, not only how it looks.' },
  shared: {
    icon: Layers,
    text: 'Changes shared building blocks, so other pages can look different too.',
  },
}
function send() {
  const brief: Brief = { title: title.value.trim(), criteria: filled.value, repo: props.repo }
  emit('act', 'send', JSON.stringify(brief))
}
</script>
<template>
  <p v-if="!patch">There is nothing to send yet. Describe a change first.</p>
  <form v-else @submit.prevent="send">
    <template v-if="shots.length">
      <div class="row toggles">
        <button
          type="button"
          v-for="(v, i) in ['Before', 'After']"
          :key="v"
          :class="{ active: after === !!i }"
          :aria-pressed="after === !!i"
          @click="after = !!i"
        >
          {{ v }}</button><span class="end" /><button
          type="button"
          v-for="[w, name] in [
            [1440, 'Desktop'],
            [390, 'Phone'],
          ] as const"
          :key="w"
          :class="{ active: width === w }"
          :aria-pressed="width === w"
          @click="width = w"
        >
          {{ name }}
        </button>
      </div>
      <div class="capture" :key="String(after) + width">
        <img
          :style="{ maxWidth: width + 'px' }"
          :src="'/shot/' + shots[after ? 1 : 0] + '-' + width + '.png'"
          :alt="(after ? 'After' : 'Before') + ' the change'"
        />
      </div>
    </template>
    <p v-if="handoff" class="summary">{{ handoff.summary }}</p>
    <template v-if="!sent && !over && state.phase !== 'uncertain'">
      <label v-if="!state.pr"
        >Name of this change
        <input v-model="title" minlength="3" maxlength="80" required />
      </label>
      <fieldset>
        <legend>How can your developer tell it works?</legend>
        <div v-for="(_, i) in criteria" :key="i" class="row">
          <input
            v-model="criteria[i]"
            :aria-label="'Check ' + (i + 1)"
            maxlength="200"
            placeholder="For example: Beer shows 16+ below the price"
          /><button
            type="button"
            :aria-label="'Remove check ' + (i + 1)"
            :disabled="criteria.length < 2"
            @click="criteria.splice(i, 1)"
          >
            <X :size="15" />
          </button>
        </div>
        <button v-if="criteria.length < 8" type="button" @click="criteria.push('')">
          <Plus :size="15" />Add a check
        </button>
      </fieldset>
    </template>
    <ul aria-label="Good to know">
      <li v-for="fact in facts" :key="fact.kind">
        <component :is="notes[fact.kind].icon" :size="16" />{{ notes[fact.kind].text }}
      </li>
      <li v-if="checked" class="ok">
        <Check :size="16" />{{ state.checks.length }} automatic checks passed on desktop and phone.
      </li>
    </ul>
    <template v-if="state.phase === 'uncertain'">
      <p>Studio could not confirm that this arrived. Check again before changing anything.</p>
      <button type="button" class="primary" :disabled="disabled" @click="emit('act', 'send')">
        Check again
      </button>
    </template>
    <a v-else-if="sent || over" :href="state.pr" target="_blank" rel="noopener">Open on GitHub ↗</a>
    <button
      v-else-if="!checked"
      type="button"
      class="primary"
      :disabled="disabled"
      @click="emit('act', 'verify')"
    >
      Run checks
    </button>
    <template v-else>
      <button class="primary" :disabled="disabled || !repo || !filled.length || title.trim().length < 3">
        <Send :size="15" />{{ state.pr ? 'Send update' : 'Send to developer' }}
      </button>
      <p v-if="repo" class="note">
        Goes to GitHub ({{ repo }}) with your request, these checks and the screenshots. Everyone with
        access to it can read them. Nothing goes live until a developer accepts it.
      </p>
      <p v-else class="note">This shop is not connected to GitHub yet. Ask a developer to set it up.</p>
    </template>
    <details>
      <summary>Developer details</summary>
      <p>{{ files.join(', ') }}</p>
      <p>{{ state.proposal }} → main · {{ state.head.slice(0, 7) }}</p>
      <div class="record" v-for="check in state.checks" :key="check">
        <Check :size="15" />{{ check }}
      </div>
      <pre><span v-for="line in patch.split('\n')" :class="{added:line.startsWith('+'),removed:line.startsWith('-')}">{{line+'\n'}}</span></pre>
    </details>
  </form>
</template>
<style scoped>
.capture {
  max-height: 30vh;
}
.toggles {
  margin-top: 10px;
}
form > label,
legend {
  font-weight: 600;
  font-size: 13px;
  padding: 0;
}
label input {
  margin-top: 7px;
  font-weight: 400;
}
fieldset {
  border: 0;
  padding: 0;
  margin: 4px 0 14px;
}
legend {
  margin-bottom: 7px;
}
fieldset input {
  margin-bottom: 7px;
}
.summary {
  color: inherit;
}
ul {
  list-style: none;
  padding: 0;
  margin: 0 0 16px;
}
li {
  display: flex;
  gap: 9px;
  align-items: center;
  padding: 5px 0;
  color: #8a4b12;
}
li.ok {
  color: #1d7a55;
}
li svg {
  flex: none;
}
.note {
  font-size: 12px;
  margin: 10px 0;
}
details {
  border-top: 1px solid var(--line);
  margin-top: 14px;
}
details p {
  font-size: 12px;
  overflow-wrap: anywhere;
}
</style>
