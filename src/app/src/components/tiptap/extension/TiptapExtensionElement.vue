<script setup lang="ts">
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount, useId } from 'vue'
import { TextSelection } from 'prosemirror-state'
import { NodeViewWrapper, NodeViewContent, nodeViewProps } from '@tiptap/vue-3'
import { kebabCase } from 'scule'
import { getComponentLabel } from '../../../utils/tiptap/slots'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import { useStudio } from '../../../composables/useStudio'
import { standardNuxtUIComponents, computeStandardDragActions } from '../../../utils/tiptap/editor'
import type { DropdownMenuItem } from '@nuxt/ui/runtime/components/DropdownMenu.vue.d.ts'
import { useI18n } from 'vue-i18n'
import { useSectionHighlight } from '../../../composables/useSectionHighlight'
import { propsFocusRequest } from '../../../composables/usePageSelect'
import { selectionInBlock } from '../../../utils/block-collapse'

const nodeProps = defineProps(nodeViewProps)

const node = computed(() => nodeProps.node)

const { host } = useStudio()
const { t } = useI18n()

// Elkedai: the card's grip is the block's drag handle (data-drag-handle, element spec `draggable`) and opens the
// block menu: duplicate, copy, move up/down (the keyboard alternative to dragging), insert, delete. Built on open,
// because the block's position changes as the document does.
// The head keeps mousedown from ProseMirror, except on the grip: TipTap starts a block drag from that mousedown.
function onHeadMousedown(event: MouseEvent) {
  if ((event.target as HTMLElement | null)?.closest('[data-drag-handle]')) return
  event.preventDefault()
}
const gripItems = ref<DropdownMenuItem[][]>([])
function onGripMenu(open: boolean) {
  if (!open) return
  const pos = nodeProps.getPos()
  if (typeof pos !== 'number') return
  const [, ...groups] = computeStandardDragActions(nodeProps.editor as unknown as Parameters<typeof computeStandardDragActions>[0], { node: nodeProps.node.toJSON(), pos }, t)
  gripItems.value = [[{ type: 'label', label: displayName.value }], ...groups]
}

// Elkedai: blocks start collapsed, so a page reads as its list of components. The cursor going inside one while the
// editor has focus (a click on the page, a slash insert, typing) opens it; nested blocks on the way open too, as each
// contains it. Focus matters: on load the cursor sits at the start of the document, inside the first block.
// Click-to-edit focuses a frame after selecting, hence the focus event; it scrolled while the block was still shut.
// The header keeps mousedown from ProseMirror: else a click there puts the cursor in the first child, opening it too.
const collapsed = ref(true)
const slotsId = useId()
function openIfSelected() {
  const { editor } = nodeProps
  if (!collapsed.value || !editor.isFocused) return
  const { from, to } = editor.state.selection
  if (!selectionInBlock({ from, to }, nodeProps.getPos(), nodeProps.node.nodeSize)) return
  collapsed.value = false
  nextTick(() => editor.commands.scrollIntoView())
}
onMounted(() => {
  openIfSelected()
  nodeProps.editor.on('selectionUpdate', openIfSelected)
  nodeProps.editor.on('focus', openIfSelected)
})
onBeforeUnmount(() => {
  nodeProps.editor.off('selectionUpdate', openIfSelected)
  nodeProps.editor.off('focus', openIfSelected)
})
const openPropsPopover = ref(false)
const isEditable = ref(true) // TODO: Connect to editor state

// Elkedai: opening a block's properties marks its section on the site.
const sectionHighlight = useSectionHighlight()
watch(openPropsPopover, (open) => {
  const pos = nodeProps.getPos()
  if (open && typeof pos === 'number') sectionHighlight.highlightAt(nodeProps.editor.state.doc, pos)
})

// Click-to-edit: a click on a prop field on the page (image, button) opens these properties
// with that field focused.
const focusProp = ref<string | null>(null)
watch(propsFocusRequest, (request) => {
  if (!request || request.pos !== nodeProps.getPos()) return
  propsFocusRequest.value = null
  focusProp.value = request.field
  openPropsPopover.value = true
}, { immediate: true })
watch(openPropsPopover, (open) => {
  if (!open) focusProp.value = null
})

// Reka focuses the first field on open: keep it away from the requested field.
const popoverContent = {
  onOpenAutoFocus: (event: Event) => {
    if (focusProp.value) event.preventDefault()
  },
}

const componentTag = computed(() => nodeProps.node.attrs.tag)
const componentName = computed(() => getComponentLabel(componentTag.value, componentMeta.value))
const slots = computed(() => componentMeta.value?.meta.slots || [])
const hasSlots = computed(() => nodeProps.node.content.size > 0)
const componentProps = computed(() => nodeProps.node.attrs.props || {})
const propsCount = computed(() => Object.keys(componentProps.value).length)
const componentMeta = computed(() => host.meta.editor.components.get().find(c => kebabCase(c.name) === kebabCase(componentTag.value)))

// Nuxt UI Components bindings
const nuxtUIComponent = computed(() => standardNuxtUIComponents[componentTag.value])
const displayName = computed(() => nuxtUIComponent.value?.name || componentName.value)
const displayIcon = computed(() => nuxtUIComponent.value?.icon || 'i-lucide-box')

const availableSlots = computed(() => componentMeta.value?.meta.slots.map(s => s.name) || ['default'])
const usedSlots = computed(() => {
  const slots = (node.value.content?.content || []) as ProseMirrorNode[]
  return slots.map(s => s.attrs.name)
})
const hasUnusedSlots = computed(() => availableSlots.value.some(s => !usedSlots.value.includes(s)))

function onToggleCollapse(event: Event) {
  event.stopPropagation()
  event.preventDefault()

  if (hasSlots.value) {
    collapsed.value = !collapsed.value
  }
  else {
    openPropsPopover.value = true
  }
}

function onAddSlot(event: Event) {
  event.stopPropagation()
  event.preventDefault()

  const unusedSlot = availableSlots.value.find(s => !usedSlots.value.includes(s))
  if (unusedSlot) {
    addSlot(unusedSlot)
  }
}

function onDelete(event: Event) {
  event.stopPropagation()
  event.preventDefault()
  nodeProps.deleteNode()
}

function addSlot(name: string) {
  const { editor } = nodeProps
  const slots = (node.value.content?.content || []) as ProseMirrorNode[]

  // Calculate position to insert new slot at the end
  const elementSize = slots.map(s => s.nodeSize).reduce((acc, cur) => acc + cur, 1)
  const pos = nodeProps.getPos()

  if (typeof pos === 'undefined') {
    return
  }

  // Create slot with empty paragraph
  const pNode = editor.schema.nodes.paragraph.create({}, [])
  const slotNode = editor.schema.nodes.slot.create({ name }, pNode)

  // Insert and focus
  const tr = editor.state.tr.insert(pos + elementSize, slotNode)
  tr.setSelection(TextSelection.near(tr.doc.resolve(pos + elementSize)) as never)
  editor.view.dispatch(tr)
  editor.view.focus()
}

function updateComponentProps(props: Record<string, unknown>) {
  nodeProps.updateAttributes({ props })
}
</script>

<template>
  <!-- Elkedai: a block is a design system card (`.card`/`.ch`/`.cb`, st.css): grip, toggle, actions, then its slots.
       The grip is the block's drag handle and menu (the editor has no floating handle).
       The head keeps mousedown from ProseMirror: else a click there puts the cursor in the first
       child, opening it too. -->
  <NodeViewWrapper
    as="div"
    class="st-block st-card"
    :class="{ 'st-card--selected': openPropsPopover }"
    :data-state="hasSlots && !collapsed ? 'open' : 'closed'"
  >
    <div
      class="st-card-head"
      :contenteditable="false"
      @mousedown="onHeadMousedown"
      @click="onToggleCollapse"
    >
      <UDropdownMenu
        v-slot="{ open }"
        :modal="false"
        :items="gripItems"
        :content="{ side: 'left' }"
        :ui="{ content: 'w-48', label: 'text-xs' }"
        @update:open="onGripMenu"
      >
        <UButton
          data-drag-handle
          draggable="true"
          color="neutral"
          variant="ghost"
          active-variant="soft"
          size="sm"
          icon="i-lucide-grip-vertical"
          :aria-label="$t('studio.tiptap.drag.handle')"
          :active="open"
          class="st-grip"
          @click.stop
        />
      </UDropdownMenu>

      <!-- The name is a real button, so the header works from the keyboard too (WCAG 2.1.1). -->
      <button
        type="button"
        class="st-card-toggle"
        :aria-expanded="hasSlots ? !collapsed : undefined"
        :aria-controls="hasSlots ? slotsId : undefined"
        :aria-haspopup="hasSlots ? undefined : 'dialog'"
        @click="onToggleCollapse"
      >
        <UIcon
          aria-hidden="true"
          :name="hasSlots ? 'i-lucide-chevron-down' : displayIcon"
          class="st-card-chev"
        />
        <span class="st-card-title">{{ displayName }}</span>
        <span
          v-if="propsCount > 0"
          class="st-card-badge"
        >{{ propsCount }} {{ propsCount === 1 ? $t('studio.tiptap.element.prop') : $t('studio.tiptap.element.props.label') }}</span>
      </button>

      <div class="st-card-actions">
        <UTooltip
          v-if="slots.length > 1 && hasUnusedSlots"
          :text="$t('studio.tiptap.element.addSlot')"
        >
          <UButton
            variant="ghost"
            color="neutral"
            class="st-card-action"
            icon="i-lucide-plus"
            :disabled="!isEditable"
            :aria-label="$t('studio.tiptap.element.addSlot')"
            @click="onAddSlot"
          />
        </UTooltip>

        <UPopover
          v-model:open="openPropsPopover"
          :content="popoverContent"
        >
          <UTooltip
            :text="$t('studio.tiptap.element.editProps')"
            :disabled="openPropsPopover"
          >
            <UButton
              variant="ghost"
              color="neutral"
              class="st-card-action"
              icon="i-lucide-pencil"
              :disabled="!isEditable"
              :aria-label="$t('studio.tiptap.element.editProps')"
              @click.stop
            />
          </UTooltip>

          <template #content>
            <TiptapComponentProps
              :node="node"
              :update-props="updateComponentProps"
              :focus-prop="focusProp ?? undefined"
              @focused="focusProp = null"
            />
          </template>
        </UPopover>

        <UTooltip :text="$t('studio.tiptap.element.delete')">
          <UButton
            variant="ghost"
            color="neutral"
            class="st-card-action"
            icon="i-lucide-trash"
            :disabled="!isEditable"
            :aria-label="$t('studio.tiptap.element.delete')"
            @click="onDelete"
          />
        </UTooltip>
      </div>
    </div>
    <div
      v-if="hasSlots"
      v-show="!collapsed"
      :id="slotsId"
      class="st-card-body st-block-body"
    >
      <NodeViewContent />
    </div>
  </NodeViewWrapper>
</template>
