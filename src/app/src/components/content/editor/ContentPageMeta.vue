<script lang="ts">
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useStudio } from '../../../composables/useStudio'
import { usePageTreeStudio } from '../../../composables/usePageTreeStudio'
import { pageTreeOptionsFor, pageTreeRootOf } from '../../../utils/page-tree-options'
import { findNode, findNodeByFsPath, loadPageTree, renamePageSlug } from '../../../utils/page-rename'
import { planRenameSlug, slugify, type PageNode } from '../../../utils/page-tree'

/**
 * After a rename Studio selects the parent folder (the old file is gone), so this editor unmounts; we reopen the page
 * and the new instance puts focus back on "Adres wijzigen".
 */
const focusAfterRename: { fsPath: string | null } = { fsPath: null }
</script>

<script setup lang="ts">
/** Elkedai fork: the editor tab with `page: true`: slug, pagina-id and the "Adres wijzigen" form. */
const props = defineProps<{
  fsPath: string
  /** Route of the page (document `path`), used when the page is not in a page tree. */
  path?: string
  pageId?: string
  /** Help text of the tab (e.g. why the address cannot be changed here). */
  hint?: string
}>()

const BASE_HINT = 'Het oude adres stuurt automatisch door naar het nieuwe.'

const { host } = useStudio()
const studio = usePageTreeStudio()
const toast = useToast()

const root = computed(() => pageTreeRootOf(host.meta.elkedai, props.fsPath))
const options = computed(() => root.value ? pageTreeOptionsFor(host.meta.elkedai, root.value) : null)

const node = ref<PageNode | null>(null)
/** Why the address is fixed (locked page or Home), same text as the page tree. */
const lockReason = ref('')
const loadError = ref('')

const route = computed(() => node.value?.route ?? props.path ?? '')
const slug = computed(() => route.value.split('/').filter(Boolean).pop() ?? '')
const parentRoute = computed(() => node.value ? node.value.route.slice(0, node.value.route.length - node.value.slug.length) : '')

const editing = ref(false)
const busy = ref(false)
const value = ref('')
const error = ref('')

const button = useTemplateRef<{ $el: HTMLElement }>('button')
const input = useTemplateRef<{ inputRef: HTMLInputElement | null }>('input')

const hintText = computed(() => {
  const next = slugify(value.value)
  return next && node.value && next !== node.value.slug ? `Nieuw adres: ${parentRoute.value}${next}. ${BASE_HINT}` : BASE_HINT
})

async function load() {
  node.value = null
  lockReason.value = ''
  loadError.value = ''
  editing.value = false
  if (!options.value) return
  const fsPath = props.fsPath
  try {
    const loaded = await loadPageTree(studio, options.value)
    if (fsPath !== props.fsPath) return
    const found = findNodeByFsPath(loaded.tree, fsPath) ?? null
    if (!found) {
      loadError.value = 'Deze pagina staat niet in de paginaboom.'
      return
    }
    // Same slug: planRenameSlug only refuses for a fixed address (Home or a locked page), with the tree's text.
    const probe = planRenameSlug(loaded.tree, found.id, found.slug, options.value.reservedSlugs ?? [], loaded.layout)
    lockReason.value = probe.ok ? '' : probe.reason
    node.value = found
    if (focusAfterRename.fsPath === fsPath) {
      focusAfterRename.fsPath = null
      await nextTick()
      button.value?.$el.focus()
    }
  }
  catch (cause) {
    loadError.value = `Paginaboom laden mislukt: ${cause instanceof Error ? cause.message : String(cause)}`
  }
}
watch(() => props.fsPath, load, { immediate: true })

async function copyPageId() {
  if (!props.pageId) return
  try {
    await navigator.clipboard.writeText(props.pageId)
    toast.add({ title: 'Pagina-id gekopieerd', color: 'success' })
  }
  catch (cause) {
    toast.add({ title: `Kopiëren mislukt: ${cause instanceof Error ? cause.message : String(cause)}`, color: 'error' })
  }
}

async function open() {
  if (!node.value) return
  value.value = node.value.slug
  error.value = ''
  editing.value = true
  await nextTick()
  input.value?.inputRef?.focus()
  input.value?.inputRef?.select()
}

async function close() {
  editing.value = false
  await nextTick()
  button.value?.$el.focus()
}

async function submit() {
  if (busy.value || !options.value) return
  busy.value = true
  error.value = ''
  const pageOptions = options.value
  try {
    const result = await renamePageSlug(studio, pageOptions, props.fsPath, value.value)
    if (!result.ok) {
      error.value = result.error
      input.value?.inputRef?.focus()
      return
    }
    if ('unchanged' in result) return close()
    editing.value = false
    toast.add({ title: `Adres is nu ${result.newId}`, color: 'success' })
    for (const warning of result.warnings) toast.add({ title: warning, color: 'warning' })
    // Studio selected the parent folder (the old file is gone): reopen the page at its new file.
    // This component may already be unmounting, so failures from here on go to a toast, not to `error`.
    try {
      const loaded = await loadPageTree(studio, pageOptions)
      const target = findNode(loaded.tree, result.newId)?.fsPath ?? result.newFsPath
      if (target) {
        focusAfterRename.fsPath = target
        await studio.open(target)
      }
    }
    catch (cause) {
      toast.add({ title: `Adres gewijzigd, maar de pagina openen mislukte: ${cause instanceof Error ? cause.message : String(cause)}`, color: 'error' })
    }
  }
  catch (cause) {
    error.value = `Adres wijzigen mislukt: ${cause instanceof Error ? cause.message : String(cause)}`
  }
  finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="px-3 pt-3 pb-1 space-y-3 text-sm">
    <dl class="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-1">
      <dt class="text-muted">
        Slug
      </dt>
      <dd class="font-mono break-all">
        {{ slug || '/' }}
      </dd>
      <template v-if="pageId">
        <dt class="text-muted">
          Pagina-id
        </dt>
        <dd class="flex items-center gap-1 min-w-0">
          <code class="font-mono break-all">{{ pageId }}</code>
          <UButton
            icon="i-lucide-clipboard"
            color="neutral"
            variant="ghost"
            size="xs"
            aria-label="Pagina-id kopiëren"
            @click="copyPageId"
          />
        </dd>
      </template>
    </dl>

    <p
      v-if="!options && hint"
      class="text-muted"
    >
      {{ hint }}
    </p>
    <p
      v-if="loadError"
      role="status"
      class="text-[#b91c1c] dark:text-[#fca5a5]"
    >
      {{ loadError }}
    </p>

    <template v-if="node">
      <form
        v-if="editing"
        novalidate
        class="space-y-1.5"
        :aria-busy="busy || undefined"
        @submit.prevent="submit"
        @keydown.esc.stop.prevent="close"
      >
        <label
          for="elk-page-slug"
          class="block font-medium text-highlighted"
        >Adres</label>
        <div class="flex items-center gap-1">
          <span
            class="font-mono text-muted"
            aria-hidden="true"
          >{{ parentRoute }}</span>
          <UInput
            id="elk-page-slug"
            ref="input"
            v-model="value"
            class="flex-1 min-w-0"
            autocomplete="off"
            :aria-invalid="error ? 'true' : undefined"
            aria-describedby="elk-page-slug-hint elk-page-slug-error"
            @update:model-value="error = ''"
          />
        </div>
        <p
          id="elk-page-slug-hint"
          class="text-xs text-muted"
        >
          {{ hintText }}
        </p>
        <p
          id="elk-page-slug-error"
          role="alert"
          class="text-xs text-[#b91c1c] dark:text-[#fca5a5]"
        >
          {{ error }}
        </p>
        <div class="flex gap-2">
          <UButton
            type="submit"
            size="sm"
            label="Wijzigen"
            :loading="busy"
          />
          <UButton
            type="button"
            size="sm"
            color="neutral"
            variant="outline"
            label="Annuleren"
            :disabled="busy"
            @click="close"
          />
        </div>
      </form>
      <div
        v-else
        class="space-y-1"
      >
        <UButton
          ref="button"
          size="sm"
          color="neutral"
          variant="outline"
          icon="i-lucide-pencil"
          label="Adres wijzigen"
          :disabled="!!lockReason"
          :aria-describedby="lockReason ? 'elk-page-locked' : undefined"
          @click="open"
        />
        <p
          v-if="lockReason"
          id="elk-page-locked"
          class="text-xs text-muted"
        >
          {{ lockReason }}
        </p>
      </div>
    </template>
  </div>
</template>
