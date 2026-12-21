<script setup lang="ts">
/**
 * Elkedai fork (`studio.elkedai.pageIds`): link field. Pick a page (stored as `/_p/<pageId>`, suffix kept)
 * or type a URL (stored as typed). The raw `/_p/…` ref is never shown.
 */
import type { FormItem } from '../../../types'
import type { PropType } from 'vue'
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { usePageLinks } from '../../../composables/usePageLinks'
import { useLinkFormField } from '../../../composables/useLinkFormField'
import { describeLink, isTypedUrl, parsePageRef, searchPages, toPageRef } from '../../../utils/page-links'
import type { PageOption } from '../../../utils/page-links'
import { keepComboboxFocus } from '../../../utils/combobox'

const props = defineProps({
  formItem: {
    type: Object as PropType<FormItem>,
    default: () => ({}),
  },
  /** Accessible name when used outside a UFormField. */
  ariaLabel: {
    type: String,
    default: undefined,
  },
  autofocus: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits<{
  /** Typed URL not yet committed to the model ('' when none). */
  'update:pending': [value: string]
  /** Enter committed a typed URL. */
  'submit': []
}>()

const model = defineModel<string>({ default: '' })

type LinkItem = { label: string, description: string, icon: string, kind: 'page' | 'url', page?: PageOption, url?: string }

const { t } = useI18n()
const { pages, refresh } = usePageLinks()
refresh().catch(error => console.error('[InputLink] could not list pages', error))

const current = computed(() => describeLink(model.value, pages.value))

const { formField, viaFieldHint } = useLinkFormField(() => current.value.kind !== 'empty')
const ownSummaryId = useId()
const summaryId = computed(() => viaFieldHint.value ? `${formField!.value!.ariaId}-hint` : ownSummaryId)
const query = ref('')
const open = ref(false)
// Arrow keys moved the highlight since the last keystroke: Enter then picks the highlighted option.
const navigated = ref(false)
const inputMenu = ref<{ inputRef: HTMLInputElement | undefined } | null>(null)

const pageItems = computed<LinkItem[]>(() => searchPages(query.value, pages.value).map(page => ({
  label: page.title,
  description: page.path,
  icon: 'i-lucide-file-text',
  kind: 'page',
  page,
})))

const typedUrl = computed(() => isTypedUrl(query.value) ? query.value.trim() : '')

const items = computed<LinkItem[]>(() => typedUrl.value
  ? [{ label: t('studio.form.link.useUrl'), description: typedUrl.value, icon: 'i-lucide-link', kind: 'url', url: typedUrl.value }, ...pageItems.value]
  : pageItems.value)

watch(typedUrl, value => emit('update:pending', value), { immediate: true })

const resultsText = computed(() => open.value ? t('studio.form.link.results', { count: pageItems.value.length }, pageItems.value.length) : '')

watch(query, () => {
  navigated.value = false
})

function choose(item: LinkItem | null | undefined) {
  if (!item) return
  if (item.kind === 'url' && item.url) {
    model.value = item.url
  }
  else if (item.page) {
    // Keep an existing #anchor/?query when switching to another page.
    const suffix = parsePageRef(model.value)?.suffix ?? ''
    model.value = toPageRef(item.page.pageId, suffix)
  }
  query.value = ''
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    navigated.value = true
    return
  }
  if (event.key !== 'Enter' || event.isComposing || navigated.value || !typedUrl.value) return
  // Typed URL + Enter: store as typed, before the listbox selects a (stale) highlighted page.
  event.preventDefault()
  event.stopPropagation()
  choose({ label: '', description: '', icon: '', kind: 'url', url: typedUrl.value })
  open.value = false
  emit('submit')
}

/** Commit a typed-but-unconfirmed URL to the model. Returns true when something was committed. */
function commitPending(): boolean {
  if (!typedUrl.value) return false
  choose({ label: '', description: '', icon: '', kind: 'url', url: typedUrl.value })
  return true
}

// Leaving the field (Tab, click elsewhere, the popover's Apply button) keeps a typed URL; plain search text is
// dropped and the stored value stays. Apply then finds nothing pending, so the URL is applied once.
function onFocusout(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && (event.currentTarget as HTMLElement).contains(next)) return
  commitPending()
}

function focus() {
  inputMenu.value?.inputRef?.focus()
}

onMounted(() => {
  if (props.autofocus) nextTick(focus)
})

defineExpose({ commitPending, focus })

async function clear() {
  model.value = ''
  await nextTick()
  inputMenu.value?.inputRef?.focus()
}
</script>

<template>
  <div class="flex flex-col gap-1 w-full">
    <div
      v-if="current.kind !== 'empty'"
      :id="summaryId"
      class="flex items-start gap-1.5 rounded border border-muted px-1.5 py-1"
    >
      <UIcon
        :name="current.kind === 'page' ? 'i-lucide-file-text' : current.kind === 'missing' ? 'i-lucide-file-x' : 'i-lucide-link'"
        :class="['size-3.5 mt-0.5 shrink-0', current.kind === 'missing' ? 'text-[#b91c1c] dark:text-[#fca5a5]' : 'text-muted']"
        aria-hidden="true"
      />
      <div class="min-w-0 flex-1">
        <template v-if="current.kind === 'page'">
          <p class="text-xs font-medium text-highlighted truncate">
            {{ current.page.title }}
          </p>
          <p class="text-xs text-muted truncate">
            {{ current.page.path }}{{ current.suffix }}
          </p>
        </template>
        <template v-else-if="current.kind === 'missing'">
          <!-- Not text-error: Nuxt UI's red is ~3.8:1 on white. #b91c1c 6.5:1 (light), #fca5a5 9.4:1 (dark). -->
          <p class="text-xs font-medium text-[#b91c1c] dark:text-[#fca5a5]">
            {{ $t('studio.form.link.missing') }}
          </p>
          <p class="text-xs text-muted">
            {{ $t('studio.form.link.missingHint') }}
          </p>
        </template>
        <template v-else>
          <p class="text-xs text-highlighted break-all">
            {{ current.url }}
          </p>
          <p class="text-xs text-muted">
            {{ $t('studio.form.link.url') }}
          </p>
        </template>
      </div>
      <UButton
        size="xs"
        color="neutral"
        variant="ghost"
        icon="i-lucide-x"
        :aria-label="$t('studio.form.link.clear')"
        @click="clear"
      />
    </div>

    <div
      @mousedown="keepComboboxFocus"
      @keydown.capture="onKeydown"
      @focusout="onFocusout"
    >
      <UInputMenu
        ref="inputMenu"
        v-model:search-term="query"
        v-model:open="open"
        :model-value="(null as unknown as undefined)"
        :items="items"
        ignore-filter
        open-on-focus
        :portal="false"
        :placeholder="$t('studio.form.link.placeholder')"
        :aria-label="ariaLabel"
        :aria-describedby="current.kind !== 'empty' && !viaFieldHint ? summaryId : undefined"
        trailing-icon="i-lucide-search"
        size="md"
        class="st-control w-full"
        @update:model-value="choose"
      >
        <template #empty>
          {{ $t('studio.form.link.noPages') }}
        </template>
      </UInputMenu>
    </div>

    <span
      class="sr-only"
      aria-live="polite"
      aria-atomic="true"
    >{{ resultsText }}</span>
  </div>
</template>
