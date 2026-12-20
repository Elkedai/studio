import { computed } from 'vue'
import { useStorage } from '@vueuse/core'
import type { Draft07 } from '@nuxt/content'
import { createSharedComposable } from './createSharedComposable'
import { useStudio } from './useStudio'
import { resolveEditorTabs, pickTab } from '../utils/editor-tabs'

export const useEditorTabs = createSharedComposable(() => {
  const { host, context } = useStudio()
  const remembered = useStorage<Record<string, string>>('studio-editor-tab', {})

  const collection = computed(() => {
    const fsPath = context.activeTree.value.currentItem.value?.fsPath
    return fsPath ? host.collection.getByFsPath(fsPath) : null
  })

  const layout = computed(() => {
    if (!collection.value) return null
    return resolveEditorTabs(collection.value.schema as Draft07, collection.value.name, host.meta.elkedai?.editorTabs?.[collection.value.name])
  })

  const active = computed<string>({
    get() {
      if (!layout.value || !collection.value) return ''
      return pickTab(layout.value, remembered.value[collection.value.name])
    },
    set(key) {
      if (!collection.value) return
      remembered.value = { ...remembered.value, [collection.value.name]: key }
    },
  })

  function activateBody() {
    if (layout.value) active.value = layout.value.bodyKey
  }

  return { layout, active, activateBody }
})
