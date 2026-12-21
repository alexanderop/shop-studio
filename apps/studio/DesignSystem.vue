<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  Boxes,
  Palette,
  Type,
  MoveHorizontal,
  BookOpen,
  ScanEye,
  RotateCcw,
  Sparkles,
} from 'lucide-vue-next'
import type { Library } from '../../packages/core/design'
const props = defineProps<{ info: Library; url: string; disabled: boolean }>()
const emit = defineEmits<{ submit: [action: 'design' | 'library', text: string] }>()
const tabs = {
  Components: Boxes,
  Colors: Palette,
  Typography: Type,
  Spacing: MoveHorizontal,
  Guidelines: BookOpen,
  Usage: ScanEye,
}
const active = ref<keyof typeof tabs>('Components')
const fonts = ['DM Sans Variable', 'Fraunces', 'Georgia', 'Arial', 'system-ui']
const frame = ref<HTMLIFrameElement>()
const request = ref('')
const libraryInput = ref<HTMLTextAreaElement>()
function copy() {
  const { colors, spacing, typography, guidelines } = props.info.design
  return { colors: { ...colors }, spacing: { ...spacing }, typography: { ...typography }, guidelines }
}
const origin = encodeURIComponent(location.origin)
const draft = ref(copy())
const valid = computed(() =>
  Object.values(draft.value.colors).every((color) => /^#[0-9a-f]{6}$/i.test(color)),
)
const payload = computed(() => JSON.stringify(draft.value))
const dirty = computed(() => payload.value !== JSON.stringify(copy()))
function preview() {
  frame.value?.contentWindow?.postMessage(
    { type: 'tokens', design: JSON.parse(payload.value) },
    new URL(props.url).origin,
  )
}
watch(payload, preview)
</script>
<template>
  <div class="library">
    <div class="intro">
      Shared across this storefront · {{ info.design.components.length }} components
    </div>
    <div class="sections">
      <button
        v-for="(icon, name) in tabs"
        :key="name"
        :aria-pressed="active === name"
        @click="active = name"
      >
        <component :is="icon" :size="15" />{{ name }}
      </button>
    </div>
    <div class="columns">
      <div class="editor" :key="active">
        <template v-if="active === 'Components'">
          <div class="row heading">
            <h3>Component library</h3>
            <span class="end" /><button class="border" @click="libraryInput?.focus()">
              <Sparkles :size="14" />Edit library
            </button>
          </div>
          <p>Claude reads these examples on each request. Expand a component to see how to use it.</p>
          <details v-for="item in info.design.components" :key="item.name">
            <summary>
              {{ item.name }} <small>{{ item.description }}</small>
            </summary>
            <p>{{ item.props }}</p>
            <code>{{ item.example }}</code>
          </details>
          <h3>Change shared components</h3>
          <p>
            Only changes inside the library can be saved here. They affect every place the component
            appears.
          </p>
          <textarea
            ref="libraryInput"
            v-model="request"
            aria-label="Library change"
            maxlength="2400"
            placeholder="Add a compact variant to UiButton…"
          ></textarea>
          <button
            class="primary"
            :disabled="disabled || !request.trim() || dirty"
            @click="emit('submit', 'library', request.trim())"
          >
            <Sparkles :size="15" />Edit library with Claude
          </button>
        </template>
        <template v-else-if="active === 'Colors'">
          <h3>Color tokens</h3>
          <p>Choose a swatch or type a six-digit hex color.</p>
          <div v-for="(_, name) in draft.colors" class="swatch">
            <input
              type="color"
              :aria-label="'Choose ' + name"
              :value="draft.colors[name]"
              @input="draft.colors[name] = ($event.target as HTMLInputElement).value"
            />
            <label :for="'hex-' + name">{{ name }}</label><input
              :id="'hex-' + name"
              v-model="draft.colors[name]"
              maxlength="7"
              pattern="#[a-fA-F0-9]{6}"
              required
            />
          </div>
        </template>
        <template v-else-if="active === 'Typography'">
          <h3>Typography</h3>
          <label v-for="key in ['heading', 'body'] as const"
            >{{ key === 'heading' ? 'Heading font' : 'Body font'
            }}<select v-model="draft.typography[key]">
              <option v-for="font in fonts">{{ font }}</option>
            </select></label
          >
          <label
            >Body size · {{ draft.typography.size }}px<input
              type="range"
              min="12"
              max="20"
              v-model.number="draft.typography.size"
          /></label>
        </template>
        <template v-else-if="active === 'Spacing'">
          <h3>Spacing and shape</h3>
          <label
            >Spacing unit · {{ draft.spacing.unit }}px<input
              type="range"
              min="2"
              max="8"
              v-model.number="draft.spacing.unit"
          /></label>
          <label
            >Corner radius · {{ draft.spacing.radius }}px<input
              type="range"
              min="0"
              max="32"
              v-model.number="draft.spacing.radius"
          /></label>
          <div class="scale" v-for="i in [1, 2, 3, 4, 5, 6, 8, 10, 12]">
            <code>--space-{{ i }}</code
            ><i :style="{ width: i * draft.spacing.unit + 'px' }" />{{ i * draft.spacing.unit }}px
          </div>
        </template>
        <template v-else-if="active === 'Guidelines'">
          <h3>Design guidelines</h3>
          <p>Claude receives these guidelines when planning or editing this proposal.</p>
          <textarea
            class="rules"
            aria-label="Design guidelines"
            v-model="draft.guidelines"
            maxlength="1400"
          ></textarea>
          <small>{{ draft.guidelines.length }} / 1400</small>
        </template>
        <template v-else>
          <h3>Where components are used</h3>
          <p>Direct references in shop templates, excluding library examples.</p>
          <div v-for="(files, name) in info.usage" class="usage">
            <strong>{{ name }}</strong><code>{{ files.join(', ') || 'No direct references' }}</code>
          </div>
        </template>
      </div>
      <div class="examples">
        <div class="row">
          <strong>Live examples</strong><span class="end" /><small>{{
            dirty ? 'Unsaved preview' : 'Current version'
          }}</small>
        </div>
        <iframe
          ref="frame"
          title="Component examples"
          sandbox="allow-scripts allow-same-origin"
          :src="url + 'design-system/index.html?studio=' + origin"
          @load="preview"
        />
      </div>
    </div>
    <div class="footer row">
      <span>{{
        !dirty
          ? 'Shop edits cannot change the library.'
          : valid
            ? 'Save as a reversible proposal edit.'
            : 'Check your hex colors before saving.'
      }}</span>
      <span class="end" />
      <button v-if="dirty" @click="draft = copy()"><RotateCcw :size="14" />Reset</button>
      <button
        class="primary"
        :disabled="disabled || !dirty || !valid"
        @click="emit('submit', 'design', payload)"
      >
        Save changes
      </button>
    </div>
  </div>
</template>
<style scoped>
.heading {
  margin-top: 14px;
}
.heading h3 {
  margin: 0;
}
.heading button {
  font-size: 12px;
  padding: 7px;
  white-space: nowrap;
}
.intro,
.footer,
small {
  font-size: 12px;
  color: var(--muted);
}
.intro {
  margin: 4px 0 16px;
}
.sections {
  display: flex;
  gap: 4px;
  overflow: auto;
  border-bottom: 1px solid var(--line);
  padding-bottom: 10px;
}
.sections [aria-pressed='true'] {
  color: var(--purple);
  background: #f1edff;
}
.columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  height: min(56vh, 590px);
  gap: 22px;
}
.editor {
  overflow: auto;
  padding: 0 12px 20px 1px;
}
.examples {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 16px;
  background: #f6f6fa;
  border-radius: 12px;
  margin: 12px 0;
}
.examples .row {
  margin-bottom: 12px;
}
iframe {
  flex: 1;
  min-height: 0;
  box-shadow: none;
  padding: 10px;
  border-radius: 10px;
}
.footer {
  padding-top: 12px;
  border-top: 1px solid var(--line);
}
h3 {
  font-size: 16px;
  margin: 20px 0 8px;
  letter-spacing: -0.3px;
}
p {
  font-size: 13px;
  margin: 5px 0 12px;
}
summary {
  font-weight: 600;
  line-height: 1.55;
}
summary small {
  display: block;
  font-weight: 400;
  padding-left: 16px;
}
details,
.usage {
  border-bottom: 1px solid var(--line);
}
code {
  display: block;
  background: #f5f4fa;
  color: #504574;
  border-radius: 6px;
  padding: 8px;
  margin-bottom: 12px;
  overflow-wrap: anywhere;
}
.usage {
  padding-top: 14px;
}
.usage code {
  margin-top: 7px;
}
label {
  display: block;
  margin: 20px 0 8px;
  font-weight: 550;
}
input,
select,
textarea {
  font: inherit;
  border: 1px solid #dcdce6;
  border-radius: 8px;
  background: white;
  color: inherit;
  padding: 9px;
  width: 100%;
  margin: 6px 0 0;
  accent-color: var(--purple);
}
textarea {
  height: 88px;
  margin-bottom: 8px;
  resize: vertical;
  line-height: 1.6;
  outline-color: var(--purple);
}
textarea:focus {
  border-color: var(--purple);
}
.rules {
  height: 250px;
}
.swatch,
.scale {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 8px 0;
}
.swatch label {
  flex: 1;
  margin: 0;
  text-transform: capitalize;
}
.swatch input {
  margin: 0;
  width: 95px;
  font: 13px monospace;
}
.swatch input:invalid {
  border-color: #b83928;
}
.swatch input[type='color'] {
  height: 38px;
  width: 42px;
  padding: 2px;
  cursor: pointer;
}
.scale code {
  width: 100px;
  margin: 0;
}
.scale i {
  background: #8764eb;
  height: 9px;
  border-radius: 2px;
}
@media (max-width: 720px) {
  .columns {
    display: flex;
    flex-direction: column-reverse;
    height: auto;
    gap: 0;
  }
  .examples {
    height: 220px;
  }
  .editor {
    overflow: visible;
  }
  .footer {
    position: sticky;
    bottom: 0;
    background: white;
    flex-wrap: wrap;
    padding: 10px 0;
  }
  .footer span:first-child {
    width: 100%;
  }
}
</style>
