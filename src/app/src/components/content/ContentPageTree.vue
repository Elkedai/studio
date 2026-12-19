<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useStudio } from '../../composables/useStudio'
import { usePageTreeStudio } from '../../composables/usePageTreeStudio'
import { createPageTree } from '../../utils/page-tree-view'

const { host, documentTree } = useStudio()
const options = host.meta.elkedai?.pageTree
const view = createPageTree(usePageTreeStudio(), {
  lockedPages: options?.lockedPages ?? ['index'],
  reservedSlugs: options?.reservedSlugs ?? [],
  redirectsFile: options?.redirectsFile ?? 'redirects.yml',
  pageIds: Boolean(host.meta.elkedai?.pageIds),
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
