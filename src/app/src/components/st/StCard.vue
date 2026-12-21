<script setup lang="ts">
/**
 * Elkedai fork: one collapsible card (design system `.card`, `.ch`, `.tg`, `.acts`, `.cb`) for field groups
 * (Hero, SEO), list items (buttons, steps) and the body-fields group. Styled in st.css.
 * The toggle is a native button with aria-expanded/aria-controls; its accessible name starts with the title.
 * `open` works with v-model:open or on its own (starting at `defaultOpen`).
 */
import { computed, useId } from 'vue'

const props = withDefaults(defineProps<{
  title: string
  summary?: string
  badge?: string
  selected?: boolean
  bodyId?: string
  defaultOpen?: boolean
  /** Extra attributes for the toggle button (e.g. a data-slot an e2e test targets). */
  toggleAttrs?: Record<string, string>
}>(), {
  summary: undefined,
  badge: undefined,
  bodyId: undefined,
  defaultOpen: false,
  toggleAttrs: undefined,
})

const open = defineModel<boolean | undefined>('open', { default: undefined })
const isOpen = computed(() => open.value ?? props.defaultOpen)

const generatedId = useId()
const id = computed(() => props.bodyId || `st-card-${generatedId}`)

function toggle() {
  open.value = !isOpen.value
}
</script>

<template>
  <div
    class="st-card"
    :class="{ 'st-card--selected': selected }"
    :data-state="isOpen ? 'open' : 'closed'"
  >
    <div class="st-card-head">
      <slot name="grip" />
      <button
        type="button"
        class="st-card-toggle"
        :aria-expanded="isOpen"
        :aria-controls="id"
        v-bind="toggleAttrs"
        @click="toggle"
      >
        <UIcon
          name="i-lucide-chevron-down"
          class="st-card-chev"
          aria-hidden="true"
        />
        <span class="st-card-title">{{ title }}</span>
        <span
          v-if="summary"
          class="st-card-summary"
        >{{ summary }}</span>
        <slot name="badge">
          <span
            v-if="badge"
            class="st-card-badge"
          >{{ badge }}</span>
        </slot>
      </button>
      <div
        v-if="$slots.actions"
        class="st-card-actions"
      >
        <slot name="actions" />
      </div>
    </div>
    <div
      v-show="isOpen"
      :id="id"
      class="st-card-body"
    >
      <!-- Closed: the body element stays (aria-controls target), its content is unmounted like UCollapsible did. -->
      <slot v-if="isOpen" />
    </div>
  </div>
</template>
