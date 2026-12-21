<script setup lang="ts">
import { computed, ref, nextTick, watch, onMounted } from 'vue'
import {
  Layers,
  Code2,
  Database,
  ListChecks,
  Type,
  Hammer,
  Monitor,
  Smartphone,
  Tablet,
  RotateCw,
  ArrowUpRight,
  ArrowUp,
  GitBranch,
  Send,
  ChevronDown,
  ChevronRight,
  MousePointer2,
  MousePointerSquareDashed,
  Sparkles,
  Plus,
  Clock3,
  PanelLeft,
  Undo2,
  Redo2,
  Square,
  X,
  Check,
  LoaderCircle,
  ShieldCheck,
  Tag,
  Palette,
  ScanEye,
  Eye,
  History,
  Store,
  MessageSquare,
  CornerDownLeft,
} from 'lucide-vue-next'
import type { Proposal, Command } from '../../packages/core/proposal'

import '@fontsource-variable/inter'
import './style.css'
import DesignSystem from './DesignSystem.vue'
import type { Spot } from '../../packages/core/spot'
import type { Library } from '../../packages/core/design'
import AgentProgress from './AgentProgress.vue'
import HandoffStatus from './HandoffStatus.vue'
import SendChanges from './SendChanges.vue'
import type { Fact, Handoff } from '../../packages/core/handoff'
type Snapshot = {
  design?: Library
  versions: { head: string; label: string; created?: number; cost?: number; widths: number[] }[]
  files: string[]
  facts: Fact[]
  handoff?: Handoff
  reviewIssue: string
  project: { name: string; suggestions: { label: string; prompt: string }[] }
  proposals: { id: string; title: string | null; phase: string }[]
  planning: boolean
  spots: Spot[]
  focus?: string
  backend: boolean
  requests: { method: string; path: string; ms: number; status: number }[]
  state: Proposal
  previewUrl: string
  repo: string
  patch: string
  issue: string
  shots: string[]
}
const plan = ref(false),
  textMode = ref(false),
  replacement = ref(''),
  original = ref(''),
  search = ref('')
const snapshot = ref<Snapshot>()
const changedFiles = computed(() => snapshot.value?.files ?? [])
const s = computed(() => snapshot.value?.state)
const online = ref(false),
  sending = ref(false),
  text = ref(''),
  error = ref(''),
  inspecting = ref(false),
  selected = ref(''),
  mode = ref('Desktop'),
  reload = ref(0),
  tab = ref('Assistant'),
  collapsed = ref(false),
  dialog = ref('')
// Paths, revisions and requests stay out of the way until someone asks for them.
const technical = ref(false)
try {
  technical.value = localStorage.getItem('developer') === 'on'
} catch {}
watch(technical, (on) => {
  try {
    localStorage.setItem('developer', on ? 'on' : 'off')
  } catch {}
})
const frame = ref<HTMLIFrameElement>(),
  conversation = ref<HTMLElement>(),
  prompt = ref<HTMLTextAreaElement>(),
  modal = ref<HTMLDialogElement>()
const token = document.querySelector<HTMLMetaElement>('meta[name=studio]')!.content
function connect() {
  const ws = new WebSocket('ws://' + location.host + '/events', token)
  ws.onmessage = (e) => {
    const data = JSON.parse(e.data)
    if (!data.state) {
      if (snapshot.value) snapshot.value.requests = data.requests
      return
    }
    snapshot.value = data
    online.value = true
  }
  ws.onclose = () => {
    online.value = false
    setTimeout(async () => {
      try {
        const html = await (await fetch('/')).text()
        if (!html.includes(token)) return location.reload()
      } catch {}
      connect()
    }, 1500)
  }
}
onMounted(connect)
const chosen = ref('')
const historyWidth = ref(1440)
const versions = computed(() => snapshot.value?.versions ?? [])
const current = computed(() => s.value?.current ?? s.value?.head)
const viewed = computed(() => versions.value.find((v) => v.head === chosen.value))
function showVersions() {
  chosen.value = current.value ?? ''
  historyWidth.value = mode.value === 'Mobile' ? 390 : 1440
  open('Version history')
}
const loaded = ref(false)
const stalled = ref(false)
const generation = computed(() => [s.value?.proposal, s.value?.head, reload.value].join('-'))
watch([generation, () => snapshot.value?.previewUrl, loaded], (_, old, cleanup) => {
  if (old[0] !== generation.value || old[1] !== snapshot.value?.previewUrl) loaded.value = false
  stalled.value = false
  if (!loaded.value && snapshot.value?.previewUrl) {
    const timer = setTimeout(() => (stalled.value = true), 10000)
    cleanup(() => clearTimeout(timer))
  }
})
const src = computed(() =>
  snapshot.value?.previewUrl
    ? snapshot.value.previewUrl +
      '?picker=' +
      encodeURIComponent(location.origin) +
      '&generation=' +
      generation.value
    : '',
)
const picked = computed(() => selected.value.split(' · ')[0])
const locked = computed(
  () =>
    ['editing', 'checking', 'publishing'].includes(s.value?.phase || '') ||
    sending.value ||
    snapshot.value?.planning ||
    !online.value,
)
// Claude or the checks are running, and can take another message.
const busy = computed(() => ['editing', 'checking'].includes(s.value?.phase || ''))
const sendable = computed(
  () =>
    !!text.value.trim() &&
    !finished.value &&
    (busy.value ? !plan.value && online.value && !sending.value : !locked.value),
)
const placeholder = computed(() => {
  if (finished.value) return 'Start a new proposal for another change.'
  if (plan.value) return 'Ask for a plan…'
  if (s.value?.phase === 'checking') return 'Describe the next change…'
  return busy.value ? 'Add to this change…' : 'Describe a change…'
})
const hint = computed(() => {
  if (plan.value) return 'Read-only · no edits'
  if (s.value?.phase === 'checking') return 'Sent after the checks finish'
  if (busy.value) return 'Added after Claude’s current step'
  return picked.value ? 'Selection attached' : 'Enter to send ↵'
})
function submit() {
  if (sendable.value) act(busy.value ? 'steer' : 'prompt')
}
async function editQueued(item: { id: string; text: string; selection: string }) {
  if (!(await act('unqueue', item.id))) return
  text.value = [item.text, text.value].filter((part) => part.trim()).join('\n')
  selected.value ||= item.selection
  prompt.value?.focus()
}
function money(value: number) {
  return value < 0.01 ? '<$0.01' : '$' + value.toFixed(2)
}
// A developer has the last word on it now, or it is unclear whether sending worked.
const finished = computed(
  () =>
    s.value?.phase === 'uncertain' ||
    ['developer', 'merged', 'closed'].includes(s.value?.review?.state || ''),
)
const unsent = computed(
  () => !!snapshot.value?.patch && !finished.value && s.value?.head !== s.value?.sent,
)
const phases: Record<string, string> = {
  ready: 'Draft',
  editing: 'Claude is working',
  checking: 'Being checked',
  review: 'Ready to send',
  approved: 'Ready to send',
  publishing: 'Being sent',
  published: 'With your developer',
  interrupted: 'Stopped',
  uncertain: 'Needs a second look',
}
const title = computed(
  () => snapshot.value?.proposals.find((p) => p.id === s.value?.proposal)?.title || 'New change',
)
// The shop's own button opens Studio with the element someone picked there.
const fromShop = ref('')
function receive() {
  const value = new URLSearchParams(location.hash.slice(1)).get('suggest')
  if (value === null) return
  history.replaceState(null, '', location.pathname)
  fromShop.value = value.slice(0, 1100) || 'Whole page'
  arrive()
}
function arrive() {
  if (!fromShop.value || !s.value) return
  if (!s.value.messages.length && !finished.value && s.value.head === s.value.base) attach()
  else nextTick(() => open('Suggest a change'))
}
function attach() {
  close()
  selected.value = fromShop.value
  fromShop.value = ''
  collapsed.value = false
  tab.value = 'Assistant'
  nextTick(() => prompt.value?.focus())
}
window.addEventListener('hashchange', receive)
receive()
const suggestions = computed(() =>
  (snapshot.value?.project.suggestions ?? []).map((item, i) => ({
    ...item,
    icon: [ShieldCheck, Tag, Palette][i % 3],
  })),
)
function inspect() {
  if (src.value)
    frame.value?.contentWindow?.postMessage(
      { type: 'inspect', on: inspecting.value, text: textMode.value, id: selected.value },
      new URL(src.value).origin,
    )
}
// Lines move while Claude edits. The preview reports where a marked element is now.
const moved = new Map<string, { from: number; to: number }>()
function showSpots() {
  if (src.value)
    frame.value?.contentWindow?.postMessage(
      {
        type: 'spots',
        spots: (snapshot.value?.spots ?? []).map((spot) => ({ ...spot, ...moved.get(spot.id) })),
      },
      new URL(src.value).origin,
    )
}
watch(
  () => JSON.stringify(snapshot.value?.spots),
  (value) => {
    if (value === '[]') moved.clear()
    showSpots()
  },
)
function refresh() {
  loaded.value = false
  reload.value++
}
function choose(kind: 'preview' | 'select' | 'text') {
  textMode.value = kind === 'text'
  inspecting.value = kind !== 'preview'
  if (!inspecting.value) selected.value = ''
  inspect()
}
function cancelPick() {
  if (inspecting.value) choose('preview')
}
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') cancelPick()
})
watch([inspecting, selected, textMode], inspect)
watch(
  () => s.value?.proposal,
  () => {
    selected.value = ''
    inspecting.value = false
    plan.value = false
    tab.value = 'Assistant'
    text.value = ''
    search.value = ''
    close()
    arrive()
  },
)
window.addEventListener('message', (e) => {
  if (
    !src.value ||
    e.source !== frame.value?.contentWindow ||
    e.origin !== new URL(src.value).origin ||
    e.data?.generation !== generation.value
  )
    return
  if (e.data.type === 'escape') cancelPick()
  if (e.data.type === 'ready') {
    inspect()
    showSpots()
  }
  if (e.data.type === 'moved' && Number.isInteger(e.data.from) && Number.isInteger(e.data.to))
    moved.set(String(e.data.id), { from: e.data.from, to: e.data.to })
  if (e.data.type === 'rendered') loaded.value = true
  if (e.data.type === 'blank') loaded.value = false
  if (e.data.type === 'select' && inspecting.value && typeof e.data.selection === 'string') {
    selected.value = e.data.selection.slice(0, 1100)
    inspecting.value = false
    collapsed.value = false
    tab.value = 'Assistant'
    if (textMode.value) {
      original.value = replacement.value = String(e.data.text || '').slice(0, 500)
      open('Edit text')
      nextTick(() => modal.value?.querySelector('input')?.select())
    } else nextTick(() => prompt.value?.focus())
  }
})
watch(
  () => [s.value?.messages.length, s.value?.activity.length, tab.value, snapshot.value?.planning],
  () =>
    nextTick(() =>
      conversation.value?.scrollTo({
        top: tab.value === 'Assistant' && s.value?.messages.length ? conversation.value.scrollHeight : 0,
      }),
    ),
)
watch(
  () => s.value?.head,
  (head, previous) => {
    if (
      previous &&
      head !== previous &&
      ['Review', 'Version history', 'Design system'].includes(dialog.value)
    )
      close()
  },
)
function scrollCapture(e: Event) {
  const image = e.target
  if (image instanceof HTMLImageElement && image.parentElement) image.parentElement.scrollTop = 0
}
function open(name: string) {
  dialog.value = name
  error.value = ''
  modal.value?.showModal()
}
function close() {
  modal.value?.close()
  dialog.value = ''
}
async function act(action: Command['action'], value = '') {
  if (!s.value || sending.value || !online.value) return false
  const composed = ['prompt', 'steer'].includes(action) && !value
  const c: Command = {
    action: action === 'prompt' && plan.value && composed ? 'plan' : action,
    version: s.value.version,
    id: crypto.randomUUID(),
    text: composed ? text.value.trim() : value,
    selection: composed ? selected.value : '',
  }
  if (composed && !c.text) return false
  error.value = ''
  sending.value = true
  try {
    const result = await fetch('/command', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(c),
    })
    if (!result.ok) throw Error(await result.text())
    if (composed) {
      if (text.value.trim() === c.text) text.value = ''
      selected.value = ''
      tab.value = 'Assistant'
    }
    if (['undo', 'redo', 'restore', 'design', 'library'].includes(action)) {
      selected.value = ''
      inspecting.value = false
      tab.value = 'Assistant'
    }
    close()
    return true
  } catch (e) {
    error.value = String(e)
    return false
  } finally {
    sending.value = false
  }
}
function parts(value: string) {
  return value.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((text, index) => {
    if (index % 2 === 0) return { tag: 'span', text }
    return text.startsWith('`')
      ? { tag: 'code', text: text.slice(1, -1) }
      : { tag: 'b', text: text.slice(2, -2) }
  })
}
function usePlan(content: string) {
  plan.value = false
  suggest('Implement this plan: ' + content)
}
function showApi() {
  collapsed.value = false
  tab.value = 'Activity'
  conversation.value?.scrollTo(0, 0)
}
function draftCopy() {
  const request =
    'Change ' +
    JSON.stringify(original.value) +
    ' to ' +
    JSON.stringify(replacement.value.trim()) +
    ' on the selected element.'
  close()
  suggest(request)
}
function suggest(value: string) {
  text.value = value
  prompt.value?.focus()
}
</script>
<template>
  <div class="studio" v-if="s && snapshot">
    <header class="top">
      <button class="identity" aria-label="Project menu" @click="open('Project')">
        <span class="logo"><Layers :size="21" stroke-width="2.4" /></span>Shop Studio
      </button>
      <span class="slash">/</span
      ><button class="project" @click="open('Project')">
        <Store :size="16" />{{ snapshot.project.name }} <ChevronDown :size="14" />
      </button>
      <button
        class="branch"
        :data-proposal="s.proposal"
        @click="open('Project')"
        title="Saved proposals"
      >
        <GitBranch v-if="technical" :size="13" />{{ title.slice(0, 34)
        }}<template v-if="technical"> · {{ s.proposal.slice(9, 15) }}</template>
        <ChevronDown :size="12" />
      </button>
      <div class="end"></div>
      <button
        class="designLink"
        aria-label="Design system"
        title="Design system"
        @click="open('Design system')"
      >
        <Palette :size="16" /><span>Design system</span>
      </button>
      <span class="status"><i :class="{ offline: !online }" />{{ online ? 'Local' : 'Offline' }}</span>
      <button class="mobileSwitch" @click="collapsed = !collapsed">
        {{ collapsed ? 'Assistant' : 'Preview' }}
      </button>
      <button
        class="border reviewButton"
        :class="{ primary: unsent }"
        :disabled="sending || !snapshot.previewUrl"
        @click="open('Review')"
      >
        <Send :size="15" /> {{ s.pr ? 'Review' : 'Send'
        }}<span class="extended">{{ s.pr ? ' changes' : ' to developer' }}</span>
      </button>
    </header>
    <div class="space" :class="{ showPreview: collapsed }">
      <aside v-show="!collapsed">
        <div class="tabs">
          <button
            v-for="name in ['Assistant', 'Activity']"
            :key="name"
            :class="{ current: tab === name }"
            @click="tab = name"
          >
            <component :is="name === 'Assistant' ? Sparkles : History" :size="15" />{{ name }}
          </button>
          <div class="end"></div>
          <button title="New proposal" aria-label="New proposal" @click="open('New proposal')">
            <Plus :size="18" />
          </button>
        </div>
        <div class="conversation" ref="conversation">
          <template v-if="tab === 'Assistant'">
            <div v-if="!s.messages.length" class="welcome">
              <svg class="hills" viewBox="0 0 320 88" aria-hidden="true" fill="none">
                <defs>
                  <linearGradient id="sky" x2="0.9" y2="0.7">
                    <stop stop-color="#dfdeff" />
                    <stop offset="1" stop-color="#fff0df" />
                  </linearGradient>
                </defs>
                <path fill="url(#sky)" d="M0 0h320v88H0z" />
                <circle cx="224" cy="38" r="21" fill="#fffbed" />
                <path fill="#c6bcfb" d="M0 64Q40 30 88 47T170 56T245 48T320 28V88H0Z" />
                <path fill="#9884e8" d="M0 39C62 20 112 83 180 65S273 30 320 55V88H0Z" />
                <path fill="#614bc6" d="M0 59Q60 47 127 73T244 72T320 60V88H0Z" />
                <path
                  stroke="white"
                  fill="white"
                  d="M43 14q0 12 12 12-12 0-12 12 0-12-12-12 12 0 12-12M65 9q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6"
                />
                <path
                  stroke="#7059c3"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  d="M146 29q4-1 7 3 2-5 7-6M167 19q3 0 5 3 1-4 5-4"
                />
              </svg>
              <h1>What should we build?</h1>
              <p>
                Describe a change to {{ snapshot.project.name }}, or pick an element in the preview to
                get started.
              </p>
              <h4>Try a suggestion</h4>
              <button
                class="suggestion"
                v-for="item in suggestions"
                :key="item.label"
                @click="suggest(item.prompt)"
              >
                <component :is="item.icon" :size="17" />{{ item.label }}<ArrowUpRight :size="15" />
              </button>
            </div>
            <div v-for="(msg, i) in s.messages" :key="i" :class="['bubble', msg.role]">
              <strong v-if="msg.role !== 'user'"
                ><Sparkles :size="15" />
                {{
                  msg.role === 'error'
                    ? 'Attention needed'
                    : msg.role === 'plan'
                      ? 'Plan · no files changed'
                      : 'Shop Studio'
                }}</strong
              ><template v-if="msg.role === 'user'">{{ msg.text }}</template
              ><template v-else
                ><component v-for="part in parts(msg.text)" :is="part.tag">{{
                  part.text
                }}</component></template
              >
              <ul v-if="msg.done" class="done" aria-label="Finished changes">
                <li v-for="item in msg.done" :key="item"><Check :size="13" />{{ item }}</li>
              </ul>
              <button
                v-if="msg.role === 'plan' && i === s.messages.length - 1 && !finished"
                class="border usePlan"
                @click="usePlan(msg.text)"
              >
                <Hammer :size="14" />Use plan in Build
              </button>
            </div>
            <div
              v-if="s.question && !finished"
              class="answers"
              role="group"
              :aria-label="s.question.question"
            >
              <button
                v-for="option in s.question.options"
                :key="option"
                class="border"
                :disabled="locked"
                @click="act('prompt', option)"
              >
                {{ option }}<CornerDownLeft :size="14" />
              </button>
              <small>Or type your own answer below.</small>
            </div>
            <AgentProgress
              v-if="s.activity.length"
              :key="s.proposal"
              :state="s"
              :planning="snapshot.planning"
              :focus="snapshot.focus"
              :online="online"
            />
            <HandoffStatus
              v-if="s.pr"
              :state="s"
              :unsent="unsent"
              :issue="snapshot.reviewIssue"
              :disabled="locked"
              @act="act"
            />
            <button v-if="unsent && !locked" class="border wide" @click="open('Review')">
              <Send :size="16" />{{
                s.pr ? 'Review and send the update' : 'Review and send to developer'
              }}
              <ChevronRight :size="15" />
            </button>
          </template>
          <template v-else>
            <div v-if="technical && (snapshot.backend || snapshot.requests.length)" class="network">
              <strong class="row"><Database :size="16" /> Local API <span class="end" /> SQLite</strong>
              <p v-if="!snapshot.requests.length">Waiting for the first request…</p>
              <div v-for="req in snapshot.requests" class="request">
                <b :class="{ err: req.status >= 400 }">{{ req.status }}</b><span
                  >{{ req.method }} {{ req.path }}</span
                ><small>{{ req.ms }} ms</small>
              </div>
            </div>
            <h3>Proposal activity</h3>
            <p v-if="!s.activity.length">Edits and checks will appear here once you send a request.</p>
            <div class="record" v-for="line in s.activity"><Clock3 :size="14" />{{ line }}</div>
            <p>
              {{ phases[s.phase]
              }}<template v-if="technical"> · {{ s.phase }} · {{ s.head.slice(0, 7) }}</template>
            </p>
          </template>
        </div>
        <div class="bottom">
          <p class="err" v-if="error && !dialog">{{ error }}</p>
          <ul v-if="s.queue?.length" class="queue" aria-label="Waiting messages">
            <li v-for="item in s.queue" :key="item.id">
              <Clock3 :size="14" />
              <span
                >{{ item.text }}<small>{{ busy ? 'Up next' : 'Not sent' }}</small></span
              >
              <button
                :aria-label="'Move back to composer: ' + item.text"
                title="Move back to composer"
                :disabled="sending || !online"
                @click="editQueued(item)"
              >
                <Undo2 :size="14" />
              </button>
            </li>
          </ul>
          <div v-if="versions.length > 1" class="revisionBar row">
            <button
              aria-label="Undo last edit"
              title="Undo last edit"
              :disabled="locked || finished || !s.history.length"
              @click="act('undo')"
            >
              <Undo2 :size="15" />Undo
            </button>
            <button
              aria-label="Redo last edit"
              title="Redo last edit"
              :disabled="locked || finished || !s.future?.length"
              @click="act('redo')"
            >
              <Redo2 :size="15" />Redo
            </button>
            <div class="end" />
            <button aria-label="Version history" @click="showVersions">
              <History :size="15" />History <span class="count">{{ versions.length }}</span>
            </button>
          </div>
          <div class="composer">
            <button v-if="picked" class="chip" @click="selected = ''">
              <MousePointerSquareDashed :size="14" /> {{ picked.slice(0, 32) }} <X :size="13" />
            </button>
            <textarea
              ref="prompt"
              aria-label="Describe a change"
              :placeholder="placeholder"
              v-model="text"
              maxlength="2500"
              @keydown.enter.exact.prevent="submit"
              :disabled="finished"
            ></textarea>
            <div class="row">
              <div class="modes">
                <button :aria-pressed="!plan" @click="plan = false"><Hammer :size="14" />Build</button>
                <button :aria-pressed="plan" @click="plan = true"><ListChecks :size="15" />Plan</button>
              </div>
              <div class="end"></div>
              <button
                v-if="s.phase === 'editing' || snapshot.planning"
                class="send"
                @click="act('cancel')"
                aria-label="Cancel edit"
              >
                <Square :size="14" fill="white" />
              </button>
              <button
                v-if="!snapshot.planning && (s.phase !== 'editing' || text.trim())"
                :aria-label="busy ? 'Send while working' : 'Send request'"
                class="send"
                :disabled="!sendable"
                @click="submit"
              >
                <ArrowUp :size="19" />
              </button>
            </div>
          </div>
          <div class="foot">
            <span class="claude">✳</span>Claude Code<span
              v-if="s.spent"
              title="What Claude Code reports for this proposal at API prices. Cancelled runs are not included."
              >· {{ money(s.spent) }}</span
            ><span class="end"></span><span>{{ hint }}</span>
          </div>
        </div>
      </aside>
      <section class="canvas">
        <div class="toolbar">
          <div class="row">
            <button
              :aria-label="collapsed ? 'Show assistant' : 'Hide assistant'"
              @click="collapsed = !collapsed"
            >
              <PanelLeft :size="17" />
            </button>
            <div class="divider"></div>
            <button
              v-if="technical && (snapshot.backend || snapshot.requests.length)"
              class="apiBtn"
              @click="showApi"
            >
              <Database :size="15" />API <span class="count">{{ snapshot.requests.length }}</span>
            </button>
          </div>
          <div class="devices">
            <button
              v-for="(icon, name) in { Desktop: Monitor, Tablet: Tablet, Mobile: Smartphone }"
              :key="name"
              :title="name"
              :aria-label="name"
              :aria-pressed="mode === name"
              @click="mode = name"
            >
              <component :is="icon" :size="16" />
            </button>
          </div>
          <div class="row right">
            <span class="live" v-if="src && loaded && online && !snapshot.issue"><i /> Live preview</span
            ><button aria-label="Reload preview" @click="refresh"><RotateCw :size="16" /></button
            ><a :href="snapshot.previewUrl" aria-label="Open preview" target="_blank" rel="noopener"
              ><ArrowUpRight :size="19"
            /></a>
          </div>
        </div>
        <div class="stage">
          <div
            class="preparing row"
            role="status"
            v-if="!snapshot.issue && !stalled && (!src || !loaded)"
          >
            <LoaderCircle :size="16" class="spin" />Opening preview…
          </div>
          <div v-if="stalled && !snapshot.issue" class="preparing retry" role="alert">
            <strong>Preview didn’t render</strong>
            <p>Your proposal is saved. Reload the preview or open it in a separate tab.</p>
            <button class="primary" @click="refresh">Try again</button>
            <a :href="snapshot.previewUrl" target="_blank" rel="noopener">Open preview ↗</a>
          </div>
          <p v-if="snapshot.issue" class="err">{{ snapshot.issue }}</p>
          <iframe
            v-else-if="src"
            title="Application preview"
            :key="generation"
            ref="frame"
            :class="[mode, { selecting: inspecting }]"
            :src="src"
            sandbox="allow-scripts allow-same-origin"
          />
          <div v-if="inspecting" class="tip">
            {{ textMode ? 'Pick text to replace' : 'Choose an element' }} · Esc to cancel
          </div>
        </div>
        <div class="dock" aria-label="Preview tools">
          <button :aria-pressed="!inspecting" @click="choose('preview')">
            <MousePointer2 :size="15" />Preview
          </button>
          <button :aria-pressed="inspecting && !textMode" @click="choose('select')">
            <MousePointerSquareDashed :size="16" />Select
          </button>
          <button :aria-pressed="inspecting && textMode" @click="choose('text')">
            <Type :size="16" />Edit text
          </button>
        </div>
      </section>
    </div>
    <dialog
      ref="modal"
      @close="dialog = ''"
      :class="{
        review: dialog === 'Review',
        versions: dialog === 'Version history' || dialog === 'Design system',
      }"
    >
      <div class="row">
        <h2>
          {{ dialog !== 'Review' ? dialog : s.pr ? 'Send the update' : 'Send to your developer' }}
        </h2>
        <span class="end" /><button aria-label="Close dialog" @click="close"><X :size="19" /></button>
      </div>
      <p v-if="error" class="err">{{ error }}</p>
      <form v-if="dialog === 'Edit text'" @submit.prevent="draftCopy">
        <p>Replace “{{ original }}” in the selected element. Review your request before sending.</p>
        <input aria-label="Replacement text" v-model="replacement" maxlength="500" />
        <button class="primary" :disabled="!replacement.trim() || replacement.trim() === original">
          Add to prompt
        </button>
      </form>
      <template v-if="dialog === 'Design system'">
        <DesignSystem
          v-if="snapshot.design && snapshot.previewUrl"
          :info="snapshot.design"
          :url="snapshot.previewUrl"
          :disabled="locked || finished"
          @submit="act"
        />
        <template v-else
          ><p>
            This proposal predates the shared library. Start a new proposal to explore the design system.
            Your work here stays saved.
          </p>
          <button class="primary" :disabled="locked" @click="act('new')">
            Start new proposal
          </button></template
        >
      </template>
      <template v-if="dialog === 'Project'"
        ><h3>{{ snapshot.project.name }}</h3>
        <p>
          Claude works in a private copy. The real shop only changes when a developer accepts what you
          send.
        </p>
        <button class="border" :aria-pressed="technical" @click="technical = !technical">
          <Code2 :size="15" />{{ technical ? 'Hide developer details' : 'Show developer details' }}
        </button>
        <template v-if="technical">
          <p>{{ s.proposal }} · {{ s.phase }} · {{ s.head.slice(0, 7) }}</p>
          <p>GitHub · {{ snapshot.repo || 'No origin configured' }}</p>
        </template>
        <h4>Saved proposals</h4>
        <input
          type="search"
          v-model="search"
          aria-label="Search proposals"
          placeholder="Search proposals…"
        />
        <button
          class="border wide"
          style="margin-bottom: 8px"
          v-for="{ id, title, phase } in snapshot.proposals.filter((p) =>
            (p.id + ' ' + (p.title || '')).toLowerCase().includes(search.toLowerCase()),
          )"
          :disabled="locked || id === s.proposal"
          @click="act('new', id)"
        >
          <span class="saved"
            >{{ title || 'Untitled proposal'
            }}<small
              ><template v-if="technical">{{ id.slice(9, 15) }} · </template
              >{{ phases[phase] ?? phase }}</small
            ></span
          ></button
        ><button class="border" @click="dialog = 'New proposal'">New proposal</button></template
      >
      <template v-if="dialog === 'New proposal'"
        ><p>Start from the current shop with a fresh conversation. Your work here stays saved.</p>
        <button class="primary" :disabled="locked || s.phase === 'uncertain'" @click="act('new')">
          Start new proposal
        </button></template
      >
      <template v-if="dialog === 'Version history' && viewed">
        <p>Every edit is saved here. Preview a version before restoring it.</p>
        <div class="historyLayout">
          <div class="historyList" aria-label="Saved versions">
            <button
              v-for="(v, i) in [...versions].reverse()"
              :key="v.head"
              :aria-pressed="chosen === v.head"
              @click="chosen = v.head"
            >
              <small>Version {{ versions.length - i }} <b v-if="v.head === current">Current</b></small>
              <span>{{ v.label }}</span>
              <time v-if="v.created"
                >{{
                  new Date(v.created).toLocaleString(undefined, {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })
                }}<template v-if="v.cost"> · {{ money(v.cost) }}</template></time
              >
            </button>
          </div>
          <div class="versionPreview">
            <div class="row">
              <strong>Saved preview</strong><span class="end" />
              <button
                v-for="w in [1440, 390]"
                :class="{ active: historyWidth === w }"
                @click="historyWidth = w"
              >
                {{ w === 390 ? 'Mobile' : 'Desktop' }}
              </button>
            </div>
            <div class="capture">
              <img
                v-if="viewed.widths.includes(historyWidth)"
                :src="'/shot/' + viewed.head + '-' + historyWidth + '.png'"
                :style="{ maxWidth: historyWidth + 'px' }"
                :alt="'Saved preview of ' + viewed.label"
                @load="scrollCapture"
              />
              <p v-else>No screenshot was saved for this version at this size.</p>
            </div>
            <p>
              Restoring changes the shop code and clears approval. Reviews and other database entries
              stay as they are. You can undo a restore.
            </p>
            <button
              class="primary"
              :disabled="locked || finished || chosen === current"
              @click="act('restore', chosen)"
            >
              {{ chosen === current ? 'Current version' : 'Restore this version' }}
            </button>
          </div>
        </div>
      </template>
      <SendChanges
        v-if="dialog === 'Review'"
        :key="s.head"
        :state="s"
        :shots="snapshot.shots"
        :patch="snapshot.patch"
        :files="changedFiles"
        :facts="snapshot.facts"
        :handoff="snapshot.handoff"
        :repo="snapshot.repo"
        :disabled="locked"
        @act="act"
      />
      <template v-if="dialog === 'Suggest a change'">
        <p>
          You picked <b>{{ fromShop.split(' · ')[0] }}</b> in the shop. Is this a new change, or part of
          “{{ title.slice(0, 60) }}”?
        </p>
        <button class="primary" :disabled="locked || s.phase === 'uncertain'" @click="act('new')">
          Start a new change
        </button>
        <button v-if="!finished" class="border" @click="attach">Add to this one</button>
      </template>
    </dialog>
  </div>
  <div class="loading" v-else>Connecting to Shop Studio…</div>
</template>
