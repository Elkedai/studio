<script setup lang="ts">
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import type { Editor } from '@tiptap/vue-3'
import InputLink from '../form/input/InputLink.vue'
import { usePageLinks } from '../../composables/usePageLinks'
import { linkInsertText, linkOpenTarget } from '../../utils/page-links'

const props = defineProps<{
  editor: Editor
  autoOpen?: boolean
}>()

const open = ref(false)
const url = ref('')
// Elkedai fork: internal links are `/_p/<pageId>`; InputLink shows title + path, never the raw ref.
const { pages } = usePageLinks()
const pending = ref('')
const inputLink = ref<InstanceType<typeof InputLink> | null>(null)
const openTarget = computed(() => linkOpenTarget(url.value, pages.value))

const active = computed(() => props.editor.isActive('link'))
const disabled = computed(() => {
  if (!props.editor.isEditable) return true
  const { selection } = props.editor.state
  return selection.empty && !props.editor.isActive('link')
})

let currentEditor: Editor
let updateUrlCallback: (() => void)

watch(() => props.editor, (editor) => {
  if (!editor) return

  if (currentEditor && updateUrlCallback) {
    currentEditor.off('selectionUpdate', updateUrlCallback)
  }

  const updateUrl = () => {
    const { href } = editor.getAttributes('link')
    url.value = href || ''
  }

  updateUrl()
  editor.on('selectionUpdate', updateUrl)

  currentEditor = editor
  updateUrlCallback = updateUrl
}, { immediate: true })

onBeforeUnmount(() => {
  if (currentEditor && updateUrlCallback) {
    currentEditor.off('selectionUpdate', updateUrlCallback)
  }
})

watch(active, (isActive) => {
  if (isActive && props.autoOpen) {
    open.value = true
  }
})

function setLink() {
  inputLink.value?.commitPending()
  if (!url.value) return

  const { selection } = props.editor.state
  const isEmpty = selection.empty

  let chain = props.editor.chain().focus()
  chain = chain.extendMarkRange('link').setLink({ href: url.value })

  if (isEmpty) {
    chain = chain.insertContent({ type: 'text', text: linkInsertText(url.value, pages.value) })
  }

  chain.run()
  open.value = false
}

function removeLink() {
  props.editor
    .chain()
    .focus()
    .extendMarkRange('link')
    .unsetLink()
    .setMeta('preventAutolink', true)
    .run()

  url.value = ''
  open.value = false
}

function openLink() {
  if (!openTarget.value) return
  window.open(openTarget.value, '_blank', 'noopener,noreferrer')
}

function handleKeyDown(event: KeyboardEvent) {
  // InputLink consumes Enter itself while picking a page or confirming a typed URL.
  // Only from the combobox input: Enter on a button must still click it.
  if (event.key === 'Enter' && !event.defaultPrevented && event.target instanceof HTMLInputElement) {
    event.preventDefault()
    setLink()
  }
}
</script>

<template>
  <UPopover
    v-model:open="open"
    :portal="false"
    :ui="{ content: 'p-0.5' }"
  >
    <UButton
      icon="i-lucide-link"
      color="neutral"
      active-color="primary"
      variant="ghost"
      active-variant="soft"
      size="sm"
      :active="active"
      :disabled="disabled"
      :class="[open && 'bg-elevated']"
    />

    <template #content>
      <div
        class="flex items-start gap-1 p-1 w-80"
        @keydown="handleKeyDown"
      >
        <InputLink
          ref="inputLink"
          v-model="url"
          autofocus
          :aria-label="$t('studio.tiptap.link.fieldLabel')"
          class="min-w-0 flex-1"
          @update:pending="pending = $event"
          @submit="setLink"
        />
        <div class="flex items-center">
          <UButton
            icon="i-lucide-corner-down-left"
            variant="ghost"
            size="xs"
            :disabled="!url && !pending"
            :aria-label="$t('studio.tiptap.link.applyLink')"
            :title="$t('studio.tiptap.link.applyLink')"
            @click="setLink"
          />

          <USeparator
            orientation="vertical"
            class="h-6 mx-1"
          />

          <UButton
            icon="i-lucide-external-link"
            color="neutral"
            variant="ghost"
            size="xs"
            :disabled="!openTarget"
            :aria-label="$t('studio.tiptap.link.openInNewWindow')"
            :title="$t('studio.tiptap.link.openInNewWindow')"
            @click="openLink"
          />

          <UButton
            icon="i-lucide-trash"
            color="neutral"
            variant="ghost"
            size="xs"
            :disabled="!url && !active"
            :aria-label="$t('studio.tiptap.link.removeLink')"
            :title="$t('studio.tiptap.link.removeLink')"
            @click="removeLink"
          />
        </div>
      </div>
    </template>
  </UPopover>
</template>
