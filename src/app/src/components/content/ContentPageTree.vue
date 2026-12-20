<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useStudio } from '../../composables/useStudio'
import { usePageTreeStudio } from '../../composables/usePageTreeStudio'
import { createPageTree } from '../../utils/page-tree-view'

/** Folder this tree shows: the pages root or one of `pageTree.collections` (content.vue picks it). */
const props = defineProps<{ root: string }>()

const { host, documentTree } = useStudio()
const options = host.meta.elkedai?.pageTree
const collection = options?.collections?.find(c => c.root === props.root)
const view = createPageTree(usePageTreeStudio(), collection
  ? {
      // A flat collection: no nesting, no locked pages; its own URL prefix and order file.
      lockedPages: [],
      reservedSlugs: [],
      redirectsFile: options?.redirectsFile ?? 'redirects.yml',
      pageIds: Boolean(host.meta.elkedai?.pageIds),
      root: collection.root,
      orderFile: collection.orderFile,
      base: collection.base,
      flat: true,
    }
  : {
      lockedPages: options?.lockedPages ?? ['index'],
      reservedSlugs: options?.reservedSlugs ?? [],
      redirectsFile: options?.redirectsFile ?? 'redirects.yml',
      pageIds: Boolean(host.meta.elkedai?.pageIds),
      root: options?.root ?? 'pages',
      orderFile: options?.orderFile,
    })
const container = ref<HTMLElement>()

onMounted(() => {
  container.value?.append(view.element)
  void view.refresh()
})

// Re-render when page files change (renames settle, files added elsewhere).
const stop = watch(() => documentTree.root.value, () => view.sync())
onBeforeUnmount(stop)
</script>

<template>
  <!-- Styles: assets/css/page-tree.css (only main.css reaches Studio's shadow root). -->
  <div ref="container" />
</template>
