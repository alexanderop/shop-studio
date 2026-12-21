<script setup lang="ts">
import { computed, ref, watch, nextTick } from 'vue'
import { Sparkles, ChevronDown, Check, AlertCircle, LoaderCircle } from 'lucide-vue-next'
import type { Proposal } from '../../packages/core/proposal'
const props = defineProps<{ state: Proposal; planning: boolean; focus?: string; online: boolean }>()
const expanded = ref(false)
const log = ref<HTMLElement>()
const running = computed(() => props.planning || ['editing', 'checking'].includes(props.state.phase))
// Connecting says less than the reason for it when Claude comes back to fix something.
const last = computed(() => {
  const [before, line] = [props.state.activity.at(-2), props.state.activity.at(-1) ?? '']
  return line === 'Claude Code connected' && before && /^(Fixing|Correcting)/.test(before)
    ? before
    : line
})
const failed = computed(
  () =>
    !running.value &&
    (props.state.messages.at(-1)?.role === 'error' ||
      props.state.phase === 'interrupted' ||
      (props.state.phase === 'review' && props.state.verified !== props.state.head)),
)
const actions: Record<string, string> = {
  'Updating shared tokens and guidelines': 'Applying design settings',
  'Correcting design system violations': 'Fixing design inconsistencies',
  'Fixing failed checks': 'Fixing what the checks found',
  'Message added to this change': 'Reading your message',
  'Studio · ask': 'Preparing a question',
  'Design tokens and component reuse checked': 'Checking TypeScript',
  'Opening project sources': 'Opening your shop',
  'Claude Code connected': 'Understanding your request',
  Glob: 'Finding the relevant files',
  Grep: 'Searching the shop code',
  Read: 'Reading the shop code',
  Write: 'Creating a file',
  Edit: 'Editing your shop',
  'Studio · check': 'Checking the code for errors',
  'Studio · inspect': 'Inspecting the shop in a browser',
  'Studio · api': 'Testing the shop API',
  'Studio · remove': 'Removing a file',
  'Restoring previous revision': 'Restoring the previous version',
  'Checking an isolated copy in Chromium': 'Opening a separate test preview',
  'Rechecking candidate': 'Preparing to check your changes',
  'TypeScript passed': 'Testing the desktop layout',
  '1440px · rendering and project checks passed': 'Testing the mobile layout',
  '390px · rendering and project checks passed': 'Finishing verification',
}
const title = computed(() => {
  const s = props.state
  if (!props.online) return 'Waiting to reconnect'
  if (running.value) {
    if (last.value.startsWith('Working on ')) return last.value
    if (props.focus && /^(Edit|Write) · /.test(last.value)) return 'Working on ' + props.focus
    if (last.value.includes(' · design-system/')) return 'Working on shared components'
    if (last.value.startsWith('Committed')) return 'Preparing the updated preview'
    return (
      actions[last.value] ??
      actions[last.value.split(' · ')[0]] ??
      (props.planning ? 'Planning the change' : 'Working on your shop')
    )
  }
  if (failed.value) return 'Needs attention'
  if (s.question) return 'Waiting for your answer'
  if (s.messages.at(-1)?.role === 'plan') return 'Plan ready'
  if (s.messages.at(-1)?.text === 'Planning cancelled.') return 'Planning cancelled'
  if (last.value === 'No files changed' || last.value === 'Original files restored') return last.value
  return s.verified === s.head ? 'Shop checks passed' : 'Activity summary'
})
const active = computed(() => running.value && props.online)
watch([expanded, () => props.state.activity.length], async ([open], [wasOpen]) => {
  const el = log.value
  const follow = !wasOpen || !el || el.scrollTop + el.clientHeight >= el.scrollHeight - 12
  await nextTick()
  if (open && log.value && follow) log.value.scrollTop = log.value.scrollHeight
})
watch(running, (value) => {
  if (value) expanded.value = false
})
</script>
<template>
  <section class="progress" aria-label="Agent progress" :class="{ active, failed }">
    <button
      type="button"
      class="summary"
      :aria-expanded="expanded"
      aria-controls="agent-log"
      @click="expanded = !expanded"
    >
      <span class="badge"
        ><component :is="failed || !online ? AlertCircle : active ? Sparkles : Check" :size="17"
      /></span>
      <span class="copy">
        <strong role="status" aria-live="polite" :key="title">{{ title }}</strong>
        <small
          >{{
            active
              ? planning
                ? 'Planning'
                : state.phase === 'checking'
                  ? 'Verification'
                  : 'Claude Code'
              : 'Activity'
          }}
          · {{ expanded ? 'Hide details' : 'Show details' }} ({{ state.activity.length }})</small
        >
      </span>
      <ChevronDown :size="16" class="caret" />
    </button>
    <ol v-show="expanded" id="agent-log" ref="log" tabindex="0" aria-label="Technical details">
      <li v-for="(line, i) in state.activity" :key="i">
        <LoaderCircle v-if="active && i === state.activity.length - 1" :size="13" class="spin" /><span
          v-else
          >{{ i + 1 }}</span
        >{{ line }}
      </li>
    </ol>
  </section>
</template>
<style scoped>
.progress {
  position: relative;
  margin: 14px 0;
  border: 1px solid #e1e1ea;
  border-radius: 14px;
  overflow: hidden;
  background: #fcfcfe;
  --accent: #237256;
}
.progress.active {
  --accent: #6744cf;
  border-color: #ddd3f7;
  background: linear-gradient(110deg, #f6f2ff, #fcfbff);
}
.progress.failed {
  --accent: #ac402e;
  background: #fff9f6;
}
.summary {
  display: flex;
  width: 100%;
  text-align: left;
  gap: 11px;
  padding: 14px 12px;
  align-items: center;
  color: inherit;
}
.summary:hover {
  background: #7561b107;
}
.summary:focus-visible {
  outline-offset: -3px;
}
.badge {
  flex: none;
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  background: white;
  color: var(--accent);
  border-radius: 11px;
  box-shadow: 0 1px 5px #28204317;
}
.copy {
  display: grid;
  gap: 4px;
  flex: 1;
}
strong {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
}
small {
  font-size: 11px;
  color: #68667a;
}
.caret {
  color: #757485;
  transition: transform 0.2s;
}
[aria-expanded='true'] .caret {
  transform: rotate(180deg);
}
ol {
  margin: 0;
  padding: 8px 12px 12px;
  max-height: 175px;
  overflow: auto;
  border-top: 1px solid #e7e5ef;
}
li {
  display: flex;
  align-items: baseline;
  gap: 9px;
  font:
    11px/1.6 ui-monospace,
    monospace;
  padding: 3px 0;
  overflow-wrap: anywhere;
  color: #515164;
}
li span,
li svg {
  flex: none;
  width: 18px;
  text-align: right;
  color: #888799;
}
.active li:last-child {
  color: var(--accent);
}
@media (prefers-reduced-motion: no-preference) {
  .active:after {
    content: '';
    position: absolute;
    bottom: 0;
    left: 0;
    width: 45%;
    height: 2px;
    background: linear-gradient(90deg, transparent, #9169ed, transparent);
    animation: sweep 2s infinite ease-in-out;
  }
  .active .badge svg {
    animation: pulse 1.6s ease infinite alternate;
  }
  .active strong {
    animation: appear 0.24s ease;
  }
  @keyframes pulse {
    to {
      transform: scale(1.16);
      opacity: 0.62;
    }
  }
  @keyframes appear {
    from {
      transform: translateY(3px);
      opacity: 0.4;
    }
  }
  @keyframes sweep {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(225%);
    }
  }
}
@media (prefers-reduced-motion: reduce) {
  .spin {
    animation: none;
  }
}
</style>
