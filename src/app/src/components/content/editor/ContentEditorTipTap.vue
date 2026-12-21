<script setup lang="ts">
import type { FunctionalComponent, PropType } from 'vue'
import type { Editor, JSONContent } from '@tiptap/vue-3'
import type { Draft07 } from '@nuxt/content'
import type { MarkdownDocument } from 'comark'
import type { DraftItem, DatabasePageItem } from '../../../types'
import { ref, watch, computed, nextTick, onBeforeUnmount, h, useTemplateRef } from 'vue'
import { useStudio } from '../../../composables/useStudio'
import { useStudioState } from '../../../composables/useStudioState'
import { comarkToTiptap } from '../../../utils/tiptap/comarkToTiptap'
import { tiptapToComark } from '../../../utils/tiptap/tiptapToComark'
import { removeLastEmptyParagraph } from '../../../utils/tiptap/editor'
import { pickInitialSlot } from '../../../utils/tiptap/handlers'
import { studioStarterKitOptions, createStudioExtensions } from '../../../utils/tiptap/studio-extensions'
import TiptapSpanStylePopover from '../../tiptap/TiptapSpanStylePopover.vue'
import TiptapTableGrips from '../../tiptap/TiptapTableGrips.vue'
import ContentPageMeta from './ContentPageMeta.vue'
import { useTiptapEditor } from '../../../composables/useTiptapEditor'
import { useTiptapEditorAI } from '../../../composables/useTiptapEditorAI'
import type { NestedOptions, RuleContext } from '@tiptap/extension-drag-handle'
import { excludeFrontmatterRule, dragHandleOffset } from '../../../utils/tiptap/drag-handle'
import { nodeReference } from '../../../utils/tiptap/drag-handle-reference'
import { DragHandleReset } from '../../../utils/tiptap/extensions/drag-handle-reset'
import { useSectionHighlight } from '../../../composables/useSectionHighlight'
import { createPageSelectBinding } from '../../../composables/usePageSelect'
import { useEditorTabs } from '../../../composables/useEditorTabs'
import { pickFieldsSummary } from '../../../utils/editor-tabs'
import { useAI } from '../../../composables/useAI'
import { useStorage } from '@vueuse/core'
import { findFrontmatterNode, setFrontmatter } from '../../../utils/tiptap/frontmatter-node'

const props = defineProps({
  draftItem: {
    type: Object as PropType<DraftItem>,
    required: true,
  },
})

const document = defineModel<DatabasePageItem>()

const { host } = useStudio()
const { preferences } = useStudioState()

const hasNuxtUI = host.meta.editor.components.hasNuxtUI

// Elkedai: collections with editor `tabs` show a tab bar; the active tab's frontmatter fields render in the tab panel.
const { layout: tabsLayout, active: activeTab } = useEditorTabs()
const activeTabConfig = computed(() => tabsLayout.value?.tabs.find(t => t.key === activeTab.value))
const activeTabFields = computed(() => activeTabConfig.value?.fields ?? [])
const collection = computed(() => host.collection.getByFsPath(props.draftItem.fsPath))
// Body tab fields (e.g. a hero) form one collapsible group above the content; open/closed is remembered.
const isBodyTab = computed(() => Boolean(tabsLayout.value && activeTab.value === tabsLayout.value.bodyKey))
const bodyFieldsCollapsed = useStorage('studio-body-fields-collapsed', false)
const bodyFieldsSummary = computed(() => pickFieldsSummary(tabFrontmatter.value, activeTabConfig.value?.fieldsSummary))
// Same rule as the frontmatter NodeView: no page settings for AI context files (.studio folder).
const ai = useAI(host)
const isAIContextFile = computed(() => Boolean(ai.enabled && ai.contextFolder && props.draftItem.fsPath.startsWith(ai.contextFolder)))

// Tab fields read and write the doc's frontmatter node (not a copy): saving and undo work as with the NodeView form.
const editorRoot = useTemplateRef<{ editor?: Editor }>('editorRoot')
const tiptapEditor = computed(() => editorRoot.value?.editor)
const docVersion = ref(0) // editor state is not reactive: bumped on every doc change
watch(tiptapEditor, (editor, _, onCleanup) => {
  if (!editor) return
  const onTransaction = ({ transaction }: { transaction: { docChanged: boolean } }) => {
    if (transaction.docChanged) docVersion.value++
  }
  editor.on('transaction', onTransaction)
  docVersion.value++
  onCleanup(() => editor.off('transaction', onTransaction))
}, { immediate: true })
const tabFrontmatter = computed<Record<string, unknown> | null>({
  get: () => {
    void docVersion.value
    const doc = tiptapEditor.value?.state.doc
    const found = doc ? findFrontmatterNode(doc) : null
    return found ? (found.node.attrs.frontmatter || {}) : null
  },
  set: (value) => {
    if (value) tiptapEditor.value?.commands.command(({ tr }) => setFrontmatter(tr, value) !== null)
  },
})
// Tab panel wrapper only with tabs: collections without tabs keep exactly the old markup. tabindex 0: the panel can
// lack focusable content (ARIA APG tabs).
const tabPanelAttrs = computed(() => tabsLayout.value
  ? { 'id': 'elk-tabpanel', 'role': 'tabpanel', 'tabindex': 0, 'aria-labelledby': `elk-tab-${activeTab.value}` }
  : null)
const TabPanel: FunctionalComponent<{ attrs: Record<string, unknown> | null }> = (panelProps, { slots }) =>
  panelProps.attrs ? h('div', panelProps.attrs, slots.default?.()) : slots.default?.()
TabPanel.props = ['attrs']
// Elkedai: panel head (design system `.ph`) above the tabs: page title and its address.
const panelTitle = computed(() => {
  const title = tabFrontmatter.value?.title ?? document.value?.title
  return typeof title === 'string' && title.trim() ? title : props.draftItem.fsPath.split('/').pop()?.replace(/\.md$/, '')
})
const panelPath = computed(() => typeof document.value?.path === 'string' ? document.value.path : undefined)

const {
  customHandlers,
  suggestionItems,
  toolbarItems,
  emojiItems,
  dragHandleItems,
  setSelectedNode,
} = useTiptapEditor()

// Elkedai: the node the drag handle is on (set before TipTap positions the handle). `pos` feeds nodeReference via
// `:get-referenced-virtual-element`; `onBlock` feeds dragHandleOffset. Note: @tiptap/extension-drag-handle-vue-3
// (3.33) does not pass `getReferencedVirtualElement` on to the plugin, so today the handle is measured against the
// hovered DOM and dragHandleOffset's grip insets are relative to that. Keep both: for a block card nodeDOM(pos) is
// the same card, so the insets stay right if a later version forwards the prop.
const dragHandle: { pos: number | null, onBlock: boolean } = { pos: null, onBlock: false }
// Elkedai: on a component block the handle covers the card's grip column (see dragHandleOffset). The hover event
// comes before TipTap positions the handle, so `onBlock` is current when the offset is computed.
const dragHandleOptions = {
  strategy: 'fixed' as const,
  offset: ({ rects }: { rects: { reference: { height: number }, floating: { width: number, height: number } } }) =>
    dragHandleOffset(dragHandle.onBlock, rects),
}
function onDragHandleHover(event: { node: { type?: string }, pos: number }) {
  dragHandle.pos = event.pos
  dragHandle.onBlock = event.node.type === 'element'
}

const nestedDragHandle: NestedOptions = {
  // Default edge detection makes handles unreachable for D&D.
  edgeDetection: 'none',
  rules: [
    excludeFrontmatterRule,
    {
      // slot is structural and never itself a drag target.
      id: 'excludeSlotNode',
      evaluate: (ctx: RuleContext) => ctx.node.type.name === 'slot' ? 1000 : 0,
    },
    {
      // Keeps the handler at slot level by prevent the parent component to steal the target.
      id: 'excludeElementFromOwnSlot',
      evaluate: ({ node, depth, $pos }: RuleContext) =>
        node.type.name === 'element' && $pos.depth > depth && $pos.node(depth + 1)?.type.name === 'slot'
          ? 1000
          : 0,
    },
  ],
}

const {
  MAX_AI_SELECTION_LENGTH,
  isAIValidationVisible,
  isAILanguageInputVisible,
  aiValidationDomRect,
  aiLanguageInputDomRect,
  aiExtensions,
  isAISelectionTooLarge,
  getAITransformMenuItems,
  handleAIAccept,
  handleAIDecline,
  handleLanguageSubmit,
  handleLanguageCancel,
} = useTiptapEditorAI(document)

const tiptapJSON = ref<JSONContent>()

// Elkedai: outline the site section of the block being edited (studio.elkedai.highlight).
const sectionHighlight = useSectionHighlight()
// Click-to-edit: page clicks select in this editor once it shows the clicked file.
const pageSelect = createPageSelectBinding()
onBeforeUnmount(() => pageSelect.dispose())

const editorExtensions = computed(() => [
  ...aiExtensions.value,
  DragHandleReset,
  pageSelect.extension,
  ...(sectionHighlight.enabled ? [sectionHighlight.extension] : []),
])
watch(() => props.draftItem.fsPath, fsPath => sectionHighlight.setFile(fsPath), { immediate: true })
onBeforeUnmount(() => sectionHighlight.setFile(null))

// Debug
const debug = computed(() => preferences.value.debug)
const currentTiptap = ref<JSONContent>()
const currentComark = ref<MarkdownDocument>()
const currentContent = ref<string>()

let isConverting = false

// TipTap to Markdown
watch(tiptapJSON, async (json) => {
  // Skip if already converting (prevents UEditor v-model from triggering multiple times)
  if (isConverting) {
    return
  }

  isConverting = true

  const cleanedTiptap = removeLastEmptyParagraph(json!)

  // TipTap → MarkdownDocument (internal representation)
  const comarkTree = await tiptapToComark(cleanedTiptap, {
    highlightTheme: host.meta.editor.highlightTheme,
  })

  const updatedDocument: DatabasePageItem = {
    ...document.value!,
    ...comarkTree.frontmatter,
    body: comarkTree,
  }

  document.value = updatedDocument

  // Debug: Capture current state
  if (debug.value) {
    currentTiptap.value = cleanedTiptap
    currentComark.value = comarkTree
    currentContent.value = await host.document.generate.contentFromDocument(updatedDocument) as string
  }

  isConverting = false
})

// Trigger on document changes
watch(() => `${document.value?.id}-${props.draftItem.version}-${props.draftItem.status}`, async () => {
  const comarkTree = document.value!.body
  if (!comarkTree) return
  const fsPath = props.draftItem.fsPath
  const newTiptapJSON = comarkToTiptap(comarkTree, { hasNuxtUI: hasNuxtUI.value })

  if (!tiptapJSON.value || JSON.stringify(newTiptapJSON) !== JSON.stringify(removeLastEmptyParagraph(tiptapJSON.value))) {
    tiptapJSON.value = newTiptapJSON

    if (debug.value && !currentComark.value) {
      const generatedContent = await host.document.generate.contentFromDocument(document.value!) || ''
      currentComark.value = comarkTree
      currentContent.value = generatedContent
      currentTiptap.value = JSON.parse(JSON.stringify(tiptapJSON.value))
    }
  }

  // UEditor applies the new content in its own watcher: after this tick the editor shows `comarkTree`.
  await nextTick()
  if (props.draftItem.fsPath === fsPath) pageSelect.sync(fsPath, () => document.value?.body, () => isConverting)
}, { immediate: true })
</script>

<template>
  <div class="h-full flex flex-col">
    <ContentEditorTipTapDebug
      v-if="preferences.debug"
      :current-tiptap="currentTiptap"
      :current-comark="currentComark"
      :current-content="currentContent"
    />

    <div
      v-if="tabsLayout"
      class="st-panel-head"
    >
      <!-- The title truncates: the full text is in `title`. A visually hidden comma keeps title and path apart for
           screen readers (they would otherwise read "Video/diensten/video" as one word). -->
      <h2
        class="st-panel-title"
        :title="panelPath ? `${panelTitle} ${panelPath}` : panelTitle"
      >
        {{ panelTitle }}<template v-if="panelPath">
          <span class="sr-only">, </span><span class="st-panel-path">{{ panelPath }}</span>
        </template>
      </h2>
    </div>

    <ContentEditorTabs
      v-if="tabsLayout"
      v-model:active="activeTab"
      :layout="tabsLayout"
      class="sticky top-0 z-10"
    />

    <TabPanel :attrs="tabPanelAttrs">
      <template v-if="tabsLayout">
        <div
          v-if="activeTabConfig?.page"
          data-slot="page-meta"
        >
          <ContentPageMeta
            :fs-path="draftItem.fsPath"
            :path="typeof document?.path === 'string' ? document.path : undefined"
            :page-id="typeof document?.pageId === 'string' ? document.pageId : undefined"
            :hint="activeTabConfig.hint"
          />
        </div>
        <div
          v-if="activeTabFields.length && tabFrontmatter && collection && !isAIContextFile"
          data-slot="page-fields"
          class="st-panel-body"
          :class="{ 'st-panel-body--above-editor': isBodyTab }"
        >
          <!-- Body tab: its fields are one collapsible group styled like the content blocks below. -->
          <StCard
            v-if="isBodyTab"
            data-slot="body-fields"
            :open="!bodyFieldsCollapsed"
            :title="activeTabConfig?.fieldsLabel || activeTabConfig?.label || ''"
            :summary="bodyFieldsCollapsed && bodyFieldsSummary ? bodyFieldsSummary : undefined"
            :badge="$t('studio.tiptap.element.props.fieldsCount', activeTabFields.length)"
            body-id="elk-body-fields"
            :toggle-attrs="{ 'data-slot': 'body-fields-toggle' }"
            @update:open="(open?: boolean) => bodyFieldsCollapsed = !open"
          >
            <FormSchemaBased
              v-model="tabFrontmatter"
              :collection-name="collection.name"
              :schema="collection.schema as Draft07"
              :fields="activeTabFields"
            />
          </StCard>
          <FormSchemaBased
            v-else
            v-model="tabFrontmatter"
            :collection-name="collection.name"
            :schema="collection.schema as Draft07"
            :fields="activeTabFields"
          />
        </div>
      </template>

      <UEditor
        ref="editorRoot"
        v-show="!tabsLayout || activeTab === tabsLayout.bodyKey"
        v-slot="{ editor }"
        v-model="tiptapJSON"
        class="st-editor"
        content-type="json"
        :handlers="customHandlers"
        :image="false"
        :starter-kit="studioStarterKitOptions"
        :extensions="createStudioExtensions({
          placeholder: $t('studio.tiptap.editor.placeholder'),
          hasNuxtUI,
          resolveInitialSlot: tag => pickInitialSlot(host.meta.editor.components.get().find(c => c.name === tag)?.meta.slots),
          additionalExtensions: editorExtensions,
        })"
      >
        <UEditorToolbar
          :editor="editor"
          :items="toolbarItems"
          layout="bubble"
        >
          <template #link>
            <TiptapLinkPopover :editor="editor" />
          </template>
          <template #span-style>
            <TiptapSpanStylePopover :editor="editor" />
          </template>
          <template #ai-transform>
            <UTooltip
              :text="isAISelectionTooLarge(editor) ? $t('studio.tiptap.ai.selectionTooLarge', { max: MAX_AI_SELECTION_LENGTH }) : undefined"
              :disabled="!isAISelectionTooLarge(editor)"
            >
              <UDropdownMenu
                v-slot="{ open }"
                :items="getAITransformMenuItems(editor)"
                :modal="false"
                :disabled="isAISelectionTooLarge(editor)"
              >
                <UButton
                  color="neutral"
                  variant="ghost"
                  size="sm"
                  icon="i-lucide-sparkles"
                  :active="open"
                  :disabled="isAISelectionTooLarge(editor)"
                />
              </UDropdownMenu>
            </UTooltip>
          </template>
        </UEditorToolbar>

        <!-- Elkedai: always `fixed` (important: the plugin starts it with an inline `position: absolute`). floating-ui
             measures against the element's offset parent, so the first hover placed the handle off by its wrapper's offset. -->
        <UEditorDragHandle
          v-slot="{ ui }"
          :editor="editor"
          :nested="nestedDragHandle"
          :options="dragHandleOptions"
          class="fixed!"
          :ui="{ root: 'transition-none' }"
          :get-referenced-virtual-element="() => nodeReference(editor.view, dragHandle.pos)"
          @hover="onDragHandleHover"
          @node-change="setSelectedNode"
        >
          <UDropdownMenu
            v-slot="{ open }"
            :modal="false"
            :items="dragHandleItems(editor)"
            :content="{ side: 'left' }"
            :ui="{ content: 'w-48', label: 'text-xs' }"
            @update:open="editor.chain().setMeta('lockDragHandle', $event).run()"
          >
            <UButton
              color="neutral"
              variant="ghost"
              active-variant="soft"
              size="sm"
              icon="i-lucide-grip-vertical"
              :aria-label="$t('studio.tiptap.drag.handle')"
              :active="open"
              :class="[ui.handle(), 'st-grip']"
            />
          </UDropdownMenu>
        </UEditorDragHandle>

        <TiptapTableGrips :editor="editor" />

        <UEditorSuggestionMenu
          :editor="editor"
          :items="suggestionItems"
          :limit="host.meta.editor.suggestion.limit"
        />

        <UEditorEmojiMenu
          :editor="editor"
          :items="emojiItems"
        />

        <ContentEditorAIValidation
          :show="isAIValidationVisible"
          :rect="aiValidationDomRect"
          @accept="handleAIAccept"
          @decline="handleAIDecline"
        />

        <ContentEditorAILanguageSelection
          :rect="aiLanguageInputDomRect"
          :show="isAILanguageInputVisible"
          @submit="(language) => handleLanguageSubmit(language, editor)"
          @cancel="handleLanguageCancel"
        />
      </UEditor>
    </TabPanel>
  </div>
</template>
