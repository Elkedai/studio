<script setup lang="ts">
import { computed } from 'vue'
import type { MenuDirection, MenuItem } from '../../utils/menu-tree'
import { itemLabel } from '../../utils/menu-tree'
import type { PageOption } from '../../utils/page-links'

/**
 * Elkedai fork: one level of a site menu tree (pages/menu.vue), recursive. Drag by the handle (HTML drag and drop),
 * or focus the handle and use the arrow keys; the ⋮ menu has the same moves for a single pointer (WCAG 2.5.7).
 * Submenus start collapsed: a disclosure button (aria-expanded) shows them; the page keeps which ones are open.
 */
const props = defineProps<{
  items: MenuItem[]
  pages: PageOption[]
  depth: number
  maxDepth: number
  /** Item being dragged and where it would land, for the drop indicator. */
  dragging: string | null
  dropHint: { id: string, position: 'before' | 'after' | 'inside' } | null
  /** Ids of the items whose submenu is open. */
  expanded: string[]
}>()

const emit = defineEmits<{
  'edit': [item: MenuItem]
  'remove': [item: MenuItem]
  'move': [item: MenuItem, direction: MenuDirection]
  'drag-start': [item: MenuItem]
  'drag-over': [item: MenuItem, position: 'before' | 'after' | 'inside']
  'drop': []
  'drag-end': []
  'toggle': [item: MenuItem]
}>()

const canNest = computed(() => props.depth < props.maxDepth)

function label(item: MenuItem) {
  return itemLabel(item, props.pages)
}

function target(item: MenuItem): string {
  if (item.entry) return props.pages.find(page => page.pageId === item.entry)?.path ?? ''
  return item.url ?? ''
}

function menuItems(item: MenuItem, index: number) {
  const moves = [
    { label: 'Omhoog', icon: 'i-lucide-arrow-up', disabled: index === 0, onSelect: () => emit('move', item, 'up') },
    { label: 'Omlaag', icon: 'i-lucide-arrow-down', disabled: index === props.items.length - 1, onSelect: () => emit('move', item, 'down') },
  ]
  if (props.maxDepth > 1) {
    moves.push(
      { label: 'Inspringen', icon: 'i-lucide-indent-increase', disabled: index === 0 || !canNest.value, onSelect: () => emit('move', item, 'right') },
      { label: 'Uitspringen', icon: 'i-lucide-indent-decrease', disabled: props.depth === 1, onSelect: () => emit('move', item, 'left') },
    )
  }
  return [
    [{ label: 'Bewerken', icon: 'i-lucide-pencil', onSelect: () => emit('edit', item) }],
    moves,
    [{ label: 'Verwijderen', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('remove', item) }],
  ]
}

const KEYS: Record<string, MenuDirection> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }

function onKey(event: KeyboardEvent, item: MenuItem) {
  const direction = KEYS[event.key]
  if (!direction) return
  event.preventDefault()
  emit('move', item, direction)
}

function onDragOver(event: DragEvent, item: MenuItem) {
  if (!props.dragging || props.dragging === item.id) return
  event.preventDefault()
  const row = event.currentTarget as HTMLElement
  const { top, height } = row.getBoundingClientRect()
  const y = (event.clientY - top) / height
  const position = y < 0.3 ? 'before' : y > 0.7 || !canNest.value ? 'after' : 'inside'
  emit('drag-over', item, canNest.value || position !== 'inside' ? position : 'after')
}

function hintClass(item: MenuItem) {
  if (props.dropHint?.id !== item.id) return ''
  return {
    before: 'shadow-[inset_0_2px_0_0_var(--ui-primary)]',
    after: 'shadow-[inset_0_-2px_0_0_var(--ui-primary)]',
    inside: 'ring-2 ring-inset ring-primary',
  }[props.dropHint.position]
}
</script>

<template>
  <ul
    class="flex flex-col"
    :class="depth > 1 ? 'pl-6' : ''"
  >
    <li
      v-for="(item, index) in items"
      :key="item.id"
    >
      <div
        class="group flex items-center gap-1 min-h-10 pr-1 rounded-md hover:bg-elevated"
        :class="[hintClass(item), dragging === item.id ? 'opacity-50' : '']"
        :data-menu-item="item.id"
        @dragover="onDragOver($event, item)"
        @drop.prevent="emit('drop')"
      >
        <button
          type="button"
          draggable="true"
          class="flex items-center justify-center size-8 shrink-0 rounded-md text-muted cursor-grab hover:text-highlighted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
          :aria-label="`Verplaats ${label(item).label}`"
          aria-describedby="elk-menu-move-help"
          :data-menu-handle="item.id"
          @keydown="onKey($event, item)"
          @dragstart="(event: DragEvent) => { event.dataTransfer?.setData('text/plain', item.id); emit('drag-start', item) }"
          @dragend="emit('drag-end')"
        >
          <UIcon
            name="i-lucide-grip-vertical"
            class="size-4"
          />
        </button>
        <button
          v-if="item.children?.length"
          type="button"
          class="flex items-center justify-center size-6 shrink-0 rounded-md text-muted hover:text-highlighted cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
          :aria-expanded="expanded.includes(item.id)"
          :aria-controls="`elk-menu-children-${item.id}`"
          :aria-label="`Submenu ${label(item).label} (${item.children.length})`"
          @click="emit('toggle', item)"
        >
          <UIcon
            name="i-lucide-chevron-right"
            class="size-4 transition-transform motion-reduce:transition-none"
            :class="expanded.includes(item.id) ? 'rotate-90' : ''"
          />
        </button>
        <span
          v-else
          class="size-6 shrink-0"
          aria-hidden="true"
        />
        <button
          type="button"
          class="flex-1 min-w-0 flex flex-col items-start py-1 text-left rounded-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
          :aria-label="`Bewerk ${label(item).label}`"
          :aria-describedby="target(item) ? `elk-menu-target-${item.id}` : undefined"
          @click="emit('edit', item)"
        >
          <span
            class="flex items-center gap-1.5 text-sm font-medium truncate max-w-full"
            :class="label(item).missing ? 'text-error' : 'text-highlighted'"
          >
            <UIcon
              v-if="label(item).missing"
              name="i-lucide-triangle-alert"
              class="size-4 shrink-0"
            />
            <UIcon
              v-else-if="!item.entry"
              name="i-lucide-link"
              class="size-3.5 shrink-0 text-muted"
            />
            {{ label(item).label }}
          </span>
          <span
            v-if="target(item)"
            :id="`elk-menu-target-${item.id}`"
            class="text-xs text-muted truncate max-w-full"
          >{{ target(item) }}{{ item.new_tab ? ' · nieuw tabblad' : '' }}</span>
        </button>
        <UDropdownMenu
          :items="menuItems(item, index)"
          :content="{ align: 'end' }"
        >
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-ellipsis-vertical"
            :aria-label="`Acties voor ${label(item).label}`"
          />
        </UDropdownMenu>
      </div>
      <MenuTreeItems
        v-if="item.children?.length && expanded.includes(item.id)"
        :id="`elk-menu-children-${item.id}`"
        :items="item.children"
        :pages="pages"
        :depth="depth + 1"
        :max-depth="maxDepth"
        :dragging="dragging"
        :drop-hint="dropHint"
        :expanded="expanded"
        @toggle="(i: MenuItem) => emit('toggle', i)"
        @edit="(i: MenuItem) => emit('edit', i)"
        @remove="(i: MenuItem) => emit('remove', i)"
        @move="(i: MenuItem, d: MenuDirection) => emit('move', i, d)"
        @drag-start="(i: MenuItem) => emit('drag-start', i)"
        @drag-over="(i: MenuItem, p: 'before' | 'after' | 'inside') => emit('drag-over', i, p)"
        @drop="emit('drop')"
        @drag-end="emit('drag-end')"
      />
    </li>
  </ul>
</template>
