<script setup lang="ts">
import { computed, ref, nextTick, watch, onMounted } from 'vue'
import {
  Layers,
  Monitor,
  Smartphone,
  Tablet,
  RotateCw,
  ArrowUpRight,
  ArrowUp,
  GitPullRequest,
  GitBranch,
  ChevronDown,
  ChevronRight,
  MousePointer2,
  MousePointerSquareDashed,
  Sparkles,
  Plus,
  Clock3,
  PanelLeft,
  Undo2,
  Square,
  X,
  Check,
  LoaderCircle,
  FileCode2,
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
import { products } from '../storefront/catalog'
import '@fontsource-variable/inter'
import './style.css'
type Snapshot = {
  proposals: string[]
  state: Proposal
  previewUrl: string
  repo: string
  patch: string
  issue: string
  shots: string[]
}
const snapshot = ref<Snapshot>()
const changedFiles = computed(() =>
  Array.from(
    (snapshot.value?.patch ?? '').matchAll(/^diff --git a\/apps\/storefront\/([^ ]+) b\//gm),
    (m) => m[1],
  ),
)
const s = computed(() => snapshot.value?.state)
const online = ref(false),
  sending = ref(false),
  text = ref(''),
  error = ref(''),
  inspecting = ref(false),
  selected = ref(0),
  mode = ref('Desktop'),
  reload = ref(0),
  tab = ref('Assistant'),
  collapsed = ref(false),
  dialog = ref(''),
  shotWidth = ref(1440),
  after = ref(true)
const frame = ref<HTMLIFrameElement>(),
  conversation = ref<HTMLElement>(),
  prompt = ref<HTMLTextAreaElement>(),
  modal = ref<HTMLDialogElement>()
const token = document.querySelector<HTMLMetaElement>('meta[name=studio]')!.content
function connect() {
  const ws = new WebSocket('ws://' + location.host + '/events', token)
  ws.onmessage = (e) => {
    snapshot.value = JSON.parse(e.data)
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
const generation = computed(() => s.value?.proposal + '-' + reload.value)
const src = computed(() =>
  snapshot.value?.previewUrl
    ? snapshot.value.previewUrl +
      '?studio=' +
      encodeURIComponent(location.origin) +
      '&generation=' +
      generation.value
    : '',
)
const picked = computed(() => products.find((p) => p.id === selected.value))
const locked = computed(
  () =>
    ['editing', 'checking', 'publishing'].includes(s.value?.phase || '') ||
    sending.value ||
    !online.value,
)
const finished = computed(() => ['published', 'uncertain'].includes(s.value?.phase || ''))
const suggestions = [
  {
    icon: ShieldCheck,
    label: 'Add an age warning',
    prompt:
      'Add an age restriction badge below the price on alcoholic product cards. Use the existing catalog age label.',
  },
  {
    icon: Tag,
    label: 'Show country of origin',
    prompt: 'Show the country of origin alongside the brand and volume.',
  },
  { icon: Palette, label: 'Highlight product prices', prompt: 'Make the price larger and dark green.' },
]
function inspect() {
  if (src.value)
    frame.value?.contentWindow?.postMessage(
      { type: 'inspect', on: inspecting.value, id: selected.value },
      new URL(src.value).origin,
    )
}
watch([inspecting, selected], inspect)
watch(
  () => s.value?.proposal,
  () => {
    selected.value = 0
    inspecting.value = false
    close()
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
  if (e.data.type === 'ready') inspect()
  if (e.data.type === 'select' && inspecting.value && products.some((p) => p.id === e.data.id)) {
    selected.value = e.data.id
    inspecting.value = false
    collapsed.value = false
    tab.value = 'Assistant'
    nextTick(() => prompt.value?.focus())
  }
})
watch(
  () => [s.value?.messages.length, s.value?.activity.length, tab.value],
  () =>
    nextTick(() =>
      conversation.value?.scrollTo({
        top: s.value?.messages.length ? conversation.value.scrollHeight : 0,
      }),
    ),
)
watch(
  () => s.value?.head,
  (head, previous) => {
    if (previous && head !== previous && dialog.value === 'Review') close()
  },
)
function scrollCapture(e: Event) {
  const image = e.target
  if (image instanceof HTMLImageElement && image.parentElement)
    image.parentElement.scrollTop = shotWidth.value === 390 ? 270 : 100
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
async function act(action: Command['action'], proposal = '') {
  if (!s.value || sending.value || !online.value) return
  const c: Command = {
    action,
    version: s.value.version,
    id: crypto.randomUUID(),
    text: action === 'new' ? proposal : text.value.trim(),
    product: selected.value,
  }
  if (action === 'prompt' && !c.text) return
  error.value = ''
  sending.value = true
  try {
    const result = await fetch('/command', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(c),
    })
    if (!result.ok) throw Error(await result.text())
    if (action === 'prompt' || action === 'new') {
      text.value = ''
      tab.value = 'Assistant'
    }
    if (action === 'new') {
      selected.value = 0
      inspecting.value = false
    }
    close()
  } catch (e) {
    error.value = String(e)
  } finally {
    sending.value = false
  }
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
        <Store :size="16" />Grove Market <ChevronDown :size="14" />
      </button>
      <span class="branch"><GitBranch :size="13" />{{ s.proposal.slice(0, 17) }}</span>
      <div class="end"></div>
      <span class="status"><i :class="{ offline: !online }" />{{ online ? 'Local' : 'Offline' }}</span>
      <button class="border" @click="open('Review')">
        <GitPullRequest :size="15" /> Review changes
        <span class="count">{{ changedFiles.length }}</span>
      </button>
    </header>
    <div class="space">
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
              <div class="spark"><Sparkles :size="24" fill="#7954dc" stroke-width="1.5" /></div>
              <h1>What would you like <br />to change?</h1>
              <p>
                Describe a change to your product cards, or select one in the preview to get started.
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
                {{ msg.role === 'error' ? 'Attention needed' : 'Shop Studio' }}</strong
              >{{ msg.text }}
            </div>
            <div v-if="s.phase === 'editing' || s.phase === 'checking'" class="running">
              <LoaderCircle :size="16" class="spin" />{{ s.activity.at(-1) || 'Preparing workspace…' }}
            </div>
            <button v-if="snapshot.patch && !locked" class="border wide" @click="open('Review')">
              <FileCode2 :size="16" />Review {{ changedFiles.join(', ') }} <ChevronRight :size="15" />
            </button>
          </template>
          <template v-else
            ><h3>Proposal activity</h3>
            <p v-if="!s.activity.length">Edits and checks will appear here once you send a request.</p>
            <div class="record" v-for="line in s.activity"><Check :size="15" />{{ line }}</div>
            <p>{{ s.phase }} · {{ s.head.slice(0, 7) }}</p></template
          >
        </div>
        <div class="bottom">
          <p class="err" v-if="error && !dialog">{{ error }}</p>
          <button v-if="s.history.length && !locked && !finished" class="undo" @click="act('undo')">
            <Undo2 :size="14" /> Undo last edit
          </button>
          <div class="composer">
            <button v-if="picked" class="chip" @click="selected = 0">
              <MousePointerSquareDashed :size="14" /> {{ picked.name }} · Product card <X :size="13" />
            </button>
            <textarea
              ref="prompt"
              aria-label="Describe a change"
              placeholder="Describe a change…"
              v-model="text"
              maxlength="2000"
              @keydown.enter.exact.prevent="!locked && !finished && act('prompt')"
              :disabled="finished"
            ></textarea>
            <div class="row">
              <button
                title="Select a product card"
                :class="{ active: inspecting }"
                @click="inspecting = !inspecting"
              >
                <MousePointerSquareDashed :size="17" />
              </button>
              <div class="end"></div>
              <button
                v-if="s.phase === 'editing'"
                class="send"
                @click="act('cancel')"
                aria-label="Cancel edit"
              >
                <Square :size="14" fill="white" />
              </button>
              <button
                v-else
                aria-label="Send request"
                class="send"
                :disabled="!text.trim() || locked || finished"
                @click="act('prompt')"
              >
                <ArrowUp :size="19" />
              </button>
            </div>
          </div>
          <div class="foot">
            <span class="claude">✳</span>Claude Code<span class="end"></span
            ><span v-if="picked">Shared card layout</span><span v-else>Enter to send ↵</span>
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
            <button class="select" :class="{ active: inspecting }" @click="inspecting = !inspecting">
              <MousePointerSquareDashed :size="16" />{{ inspecting ? 'Selecting' : 'Select' }}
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
            <span class="live"><i /> Live preview</span
            ><button aria-label="Reload preview" @click="reload++"><RotateCw :size="16" /></button
            ><a :href="snapshot.previewUrl" aria-label="Open preview" target="_blank" rel="noopener"
              ><ArrowUpRight :size="19"
            /></a>
          </div>
        </div>
        <div class="stage">
          <p v-if="snapshot.issue" class="err">{{ snapshot.issue }}</p>
          <iframe
            v-else-if="src"
            title="Grove storefront"
            ref="frame"
            :class="[mode, { selecting: inspecting }]"
            :src="src"
            sandbox="allow-scripts allow-same-origin"
          />
          <div v-if="inspecting" class="tip">Choose a product card in the preview</div>
        </div>
      </section>
    </div>
    <dialog ref="modal" @close="dialog = ''" :class="{ review: dialog === 'Review' }">
      <div class="row">
        <h2>{{ dialog === 'Review' ? 'Review changes' : dialog }}</h2>
        <span class="end" /><button aria-label="Close dialog" @click="close"><X :size="19" /></button>
      </div>
      <p v-if="error" class="err">{{ error }}</p>
      <template v-if="dialog === 'Project'"
        ><h3>Grove Market</h3>
        <p>Local grocery storefront · main</p>
        <p>{{ s.proposal }} · {{ s.phase }}</p>
        <p>
          Claude Code can change product card fields, their order, and typography. Changes apply across
          the catalog.
        </p>
        <p>GitHub · {{ snapshot.repo || 'No origin configured' }}</p>
        <h4>Saved proposals</h4>
        <button
          class="border wide"
          style="margin-bottom: 8px"
          v-for="id in snapshot.proposals"
          :disabled="locked || id === s.proposal"
          @click="act('new', id)"
        >
          <GitBranch :size="14" />{{ id }}</button
        ><button class="border" @click="dialog = 'New proposal'">New proposal</button></template
      >
      <template v-if="dialog === 'New proposal'"
        ><p>
          Start from main with a fresh conversation. The current branch and worktree will stay on disk.
        </p>
        <button class="primary" :disabled="locked || s.phase === 'uncertain'" @click="act('new')">
          Start new proposal
        </button></template
      >
      <template v-if="dialog === 'Review'">
        <p v-if="!snapshot.patch">No changes yet. Ask Claude to edit a product card first.</p>
        <template v-else>
          <p>{{ changedFiles.join(', ') }} · {{ s.head.slice(0, 7) }} · {{ s.phase }}</p>
          <div v-if="snapshot.shots.length" class="row toggles">
            <button
              v-for="(v, i) in ['Before', 'After']"
              :class="{ active: after === !!i }"
              @click="after = !!i"
            >
              {{ v }}</button><span class="end" /><button
              v-for="w in [1440, 390]"
              :class="{ active: shotWidth === w }"
              @click="shotWidth = w"
            >
              {{ w }}px
            </button>
          </div>
          <div class="capture" v-if="snapshot.shots.length">
            <img
              :style="{ maxWidth: shotWidth + 'px' }"
              :src="'/shot/' + snapshot.shots[after ? 1 : 0] + '-' + shotWidth + '.png'"
              @load="scrollCapture"
              alt="Verified storefront screenshot"
            />
          </div>
          <div class="record" v-for="check in s.checks"><Check :size="15" />{{ check }}</div>
          <details>
            <summary>Source diff</summary>
            <pre>{{ snapshot.patch }}</pre>
          </details>
          <p v-if="!snapshot.repo">Local proposal only. No GitHub origin configured.</p>
          <p v-else>{{ snapshot.repo }} · {{ s.proposal }} → main</p>
          <button
            v-if="s.phase === 'review' && s.verified === s.head && snapshot.shots.length"
            class="primary"
            @click="act('approve')"
          >
            Apply changes
          </button>
          <button
            v-else-if="(s.phase === 'approved' || s.phase === 'uncertain') && snapshot.shots.length"
            class="primary"
            :disabled="!s.destination || locked"
            @click="act('publish')"
          >
            {{ s.phase === 'uncertain' ? 'Check publication' : 'Create draft PR' }}
          </button>
          <a v-else-if="s.pr" :href="s.pr" target="_blank" rel="noopener">View draft PR ↗</a>
          <button v-else class="primary" :disabled="locked" @click="act('verify')">Run checks</button>
        </template></template
      >
    </dialog>
  </div>
  <div class="loading" v-else>Connecting to Shop Studio…</div>
</template>
