<script setup lang="ts">
import { nextTick, useTemplateRef } from 'vue'
import type { EditorTabsLayout } from '../../../utils/editor-tabs'

const props = defineProps<{ layout: EditorTabsLayout }>()
const active = defineModel<string>('active', { required: true })

const list = useTemplateRef<HTMLElement>('list')

function select(index: number) {
  const tabs = props.layout.tabs
  const tab = tabs[(index + tabs.length) % tabs.length]!
  active.value = tab.key
  nextTick(() => list.value?.querySelector<HTMLElement>(`#elk-tab-${tab.key}`)?.focus())
}

function onKeydown(event: KeyboardEvent, index: number) {
  const last = props.layout.tabs.length - 1
  const target = {
    ArrowRight: index + 1,
    ArrowLeft: index - 1,
    Home: 0,
    End: last,
  }[event.key]
  if (target === undefined) return
  event.preventDefault()
  select(target)
}
</script>

<template>
  <!-- Elkedai: design system `.tabs`/`.tab` (st.css): text tabs, the active one ink with a 2px bar. -->
  <div
    ref="list"
    role="tablist"
    aria-label="Pagina-onderdelen"
    class="st-tabs"
  >
    <button
      v-for="(tab, index) in layout.tabs"
      :id="`elk-tab-${tab.key}`"
      :key="tab.key"
      type="button"
      role="tab"
      class="st-tab"
      :aria-selected="active === tab.key"
      aria-controls="elk-tabpanel"
      :tabindex="active === tab.key ? 0 : -1"
      @click="active = tab.key"
      @keydown="onKeydown($event, index)"
    >
      {{ tab.label }}
    </button>
  </div>
</template>
