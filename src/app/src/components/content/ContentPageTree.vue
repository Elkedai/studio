<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useStudio } from '../../composables/useStudio'
import { usePageTreeStudio } from '../../composables/usePageTreeStudio'
import { createPageTree } from '../../utils/page-tree-view'
import { pageTreeOptionsFor } from '../../utils/page-tree-options'

/** Folder this tree shows: the pages root or one of `pageTree.collections` (content.vue picks it). */
const props = defineProps<{ root: string }>()

const { host, documentTree } = useStudio()
const view = createPageTree(usePageTreeStudio(), pageTreeOptionsFor(host.meta.elkedai, props.root))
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
