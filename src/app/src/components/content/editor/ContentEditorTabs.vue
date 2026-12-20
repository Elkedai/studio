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
  <div
    ref="list"
    role="tablist"
    aria-label="Pagina-onderdelen"
    class="flex gap-1 border-b border-default px-2 overflow-x-auto"
  >
    <button
      v-for="(tab, index) in layout.tabs"
      :id="`elk-tab-${tab.key}`"
      :key="tab.key"
      type="button"
      role="tab"
      :aria-selected="active === tab.key"
      aria-controls="elk-tabpanel"
      :tabindex="active === tab.key ? 0 : -1"
      class="flex items-center gap-1.5 px-3 py-2 -mb-px text-sm whitespace-nowrap border-b-2 rounded-t focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary"
      :class="active === tab.key
        ? 'border-primary text-highlighted font-medium'
        : 'border-transparent text-muted hover:text-default'"
      @click="active = tab.key"
      @keydown="onKeydown($event, index)"
    >
      <UIcon
        v-if="tab.icon"
        :name="tab.icon"
        class="size-4"
        aria-hidden="true"
      />
      {{ tab.label }}
    </button>
  </div>
</template>
