import { readonly, ref, onMounted, onBeforeUnmount, getCurrentInstance } from 'vue'
import { LABELS_EVENT, fieldAttrsFor, labelPage, labelsActive, notifyPreviewFrame, rootAttrsFor } from '../utils/labels-activation'

// Shared so `studioField` (called in templates) follows the same switch. Always false on
// the server and during the first client render, so SSR and hydration markup are equal.
const active = ref(false)

function sync() {
  active.value = labelsActive(window)
}

export function useStudioLabels() {
  if (getCurrentInstance()) {
    onMounted(() => {
      sync()
      window.addEventListener(LABELS_EVENT, sync)
      if (active.value) notifyPreviewFrame(window)
    })
    onBeforeUnmount(() => {
      if (typeof window !== 'undefined') window.removeEventListener(LABELS_EVENT, sync)
    })
  }

  return {
    active: readonly(active),
    label: <T extends { id?: string, body?: unknown }>(page: T | null | undefined) => labelPage(active.value, page),
    rootAttrs: (page: { id?: string } | null | undefined) => rootAttrsFor(active.value, page),
  }
}

// Reactive only because the page also calls `useStudioLabels()` (it flips the shared `active` ref on mount).
export function studioField(name: string): Record<string, string> {
  return fieldAttrsFor(active.value, name)
}
