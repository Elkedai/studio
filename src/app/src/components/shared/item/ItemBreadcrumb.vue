<script setup lang="ts">
import type { BreadcrumbItem } from '@nuxt/ui/components/Breadcrumb.vue.d.ts'
import type { DropdownMenuItem } from '@nuxt/ui/components/DropdownMenu.vue.d.ts'
import { computed, nextTick, onBeforeUnmount, ref, unref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { type TreeItem, TreeStatus } from '../../../types'
import { useStudio } from '../../../composables/useStudio'
import { findParentFromFsPath } from '../../../utils/tree'
import { folderLabel, navCrumbOwner, rootNavKey, showStudioTabs } from '../../../utils/breadcrumb'
import { useElkedaiNav } from '../../../composables/useElkedaiNav'
import { useShell } from '../../../composables/useShell'
import { useI18n } from 'vue-i18n'

const { context, host } = useStudio()

/** Without tabs, Media is reached from the site's menu: "Content ›" leads back to the start of Content. */
const { backToStart, groups, open } = useElkedaiNav()
const route = useRoute()
/** Elkedai shell: the main nav is where you choose; the root crumb ("Inhoud") is only the start of the path, not a link. */
const shell = useShell()
const labelClass = 'cursor-default pointer-events-none'
const rootIsLabel = computed(() => shell.enabled.value && (host.meta.elkedai?.nav?.length ?? 0) > 0)
const { t } = useI18n()

const currentItem = computed(() => context.activeTree.value.currentItem.value)
const tree = computed(() => context.activeTree.value.root.value)

/** Elkedai shell: the page's own title for the last crumb (the file name is lower-case and has no accents). */
const docTitle = ref<string>()
watch(() => currentItem.value?.fsPath, async (fsPath) => {
  docTitle.value = undefined
  if (!fsPath || currentItem.value.type !== 'file') return
  const doc = await host.document.db.get(fsPath).catch(() => undefined) as { title?: unknown } | undefined
  if (currentItem.value.fsPath === fsPath && typeof doc?.title === 'string' && doc.title.trim()) docTitle.value = doc.title
}, { immediate: true })

/**
 * Elkedai shell: the trail in the words of the main nav (design system: "Collecties › Pagina's › Werkwijze"):
 * the section (a label), the nav entry (opens it), folders below it, then the page title. Null outside the nav.
 */
const navItems = computed<BreadcrumbItem[] | null>(() => {
  if (!rootIsLabel.value || route.name !== 'content') return null
  const owner = navCrumbOwner(groups, currentItem.value.fsPath)
  if (!owner) return null
  const trail: BreadcrumbItem[] = []
  if (owner.section) trail.push({ label: owner.section, class: labelClass })
  trail.push({ label: owner.item.label, onClick: () => open(owner.item.action) })
  const chain: TreeItem[] = []
  let item: TreeItem | null = unref(currentItem.value)
  while (item && item.fsPath !== owner.item.action.name) {
    chain.unshift(item)
    item = findParentFromFsPath(tree.value, item.fsPath)
  }
  for (const link of chain) {
    const isPage = link.fsPath === currentItem.value.fsPath && link.type === 'file'
    trail.push({
      label: isPage ? (docTitle.value ?? link.name.replace(/\.[^.]+$/, '')) : folderLabel(link, host.meta.elkedai?.folderLabels),
      onClick: () => context.activeTree.value.select(link),
    })
  }
  return trail
})

const fullItems = computed<BreadcrumbItem[]>(() => {
  if (navItems.value) return navItems.value

  const rootTreeItem = context.activeTree.value.rootItem.value
  const rootBreadcrumbItem = {
    icon: 'i-lucide-folder-git',
    label: t(`studio.nav.${rootNavKey(rootTreeItem.name)}`, rootTreeItem.name),
    onClick: () => {
      context.activeTree.value.select(rootTreeItem)
    },
  }
  if (rootIsLabel.value && rootTreeItem.name !== 'public') {
    delete (rootBreadcrumbItem as BreadcrumbItem).onClick
    Object.assign(rootBreadcrumbItem, { class: labelClass })
  }

  const contentCrumb: BreadcrumbItem[] = rootTreeItem.name === 'public' && !showStudioTabs(host.meta.elkedai)
    ? [{ icon: 'i-lucide-folder-git', label: t('studio.nav.content'), ...(rootIsLabel.value ? { class: labelClass } : { onClick: backToStart }) }]
    : []
  if (contentCrumb.length) delete (rootBreadcrumbItem as BreadcrumbItem).icon

  if (currentItem.value.fsPath === rootTreeItem.fsPath) {
    return [...contentCrumb, rootBreadcrumbItem]
  }

  const breadcrumbItems: BreadcrumbItem[] = []

  let currentTreeItem: TreeItem | null = unref(currentItem.value)
  while (currentTreeItem) {
    const itemToSelect = currentTreeItem
    breadcrumbItems.unshift({
      label: folderLabel(currentTreeItem, host.meta.elkedai?.folderLabels),
      onClick: async () => {
        await context.activeTree.value.select(itemToSelect)
      },
    })

    currentTreeItem = findParentFromFsPath(tree.value, currentTreeItem.fsPath)
  }

  return [...contentCrumb, rootBreadcrumbItem, ...breadcrumbItems]
})

/**
 * The whole trail shows when it fits; only when it does not, the middle folds into "…" (a menu with the hidden
 * crumbs). `fullWidth` is the trail's width measured while it was shown whole.
 */
const crumbsEl = ref<HTMLElement>()
const fold = ref(false)
let fullWidth = 0
/** Width the crumbs need untruncated: Nuxt UI truncates each label, so add back what every label hides. */
function naturalWidth(el: HTMLElement) {
  const list = el.querySelector<HTMLElement>('[data-slot="list"]')
  if (!list) return el.scrollWidth
  const parts = [...list.children] as HTMLElement[]
  const gap = Number.parseFloat(getComputedStyle(list).columnGap) || 0
  const widths = parts.map((part) => {
    const label = part.querySelector<HTMLElement>('[data-slot="linkLabel"]')
    return part.getBoundingClientRect().width + (label ? label.scrollWidth - label.clientWidth : 0)
  })
  return widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, parts.length - 1)
}
function measure() {
  const el = crumbsEl.value
  if (!el) return
  if (!fold.value) fullWidth = naturalWidth(el)
  fold.value = fullItems.value.length > 2 && fullWidth > el.clientWidth + 1
}
const resizeObserver = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(() => measure())
watch(crumbsEl, (el, old) => {
  if (old) resizeObserver?.unobserve(old)
  if (el) resizeObserver?.observe(el)
})
watch(fullItems, async () => {
  fold.value = false
  await nextTick()
  measure()
}, { immediate: true })
onBeforeUnmount(() => resizeObserver?.disconnect())

const items = computed<BreadcrumbItem[]>(() => {
  const allItems = fullItems.value
  if (fold.value) {
    const firstItem = allItems[0]
    const lastItem = allItems[allItems.length - 1]
    const hiddenItems = allItems.slice(1, -1)

    const dropdownItems: DropdownMenuItem[] = hiddenItems.map(item => ({
      label: item.label,
      onSelect: item.onClick,
      disabled: !item.onClick,
    }))

    return [
      firstItem,
      {
        slot: 'ellipsis',
        icon: 'i-lucide-ellipsis',
        children: dropdownItems,
      },
      lastItem,
    ]
  }

  return allItems
})
</script>

<template>
  <div
    ref="crumbsEl"
    class="flex flex-1 min-w-0 items-center gap-1 overflow-hidden"
  >
    <UBreadcrumb
      :items="items"
      color="neutral"
      :ui="{ link: 'text-sm font-medium', list: 'gap-0.5', separatorIcon: 'size-3', linkLeadingIcon: 'size-4' }"
    >
      <template #ellipsis="{ item }: { item: DropdownMenuItem }">
        <UDropdownMenu :items="item.children">
          <UButton
            :icon="item.icon"
            color="neutral"
            variant="link"
            class="p-0.5"
            :aria-label="$t('studio.breadcrumb.more')"
          />
        </UDropdownMenu>
      </template>
    </UBreadcrumb>
    <ItemBadge
      v-if="currentItem.status && currentItem.status !== TreeStatus.Opened"
      :status="currentItem.status"
      size="xs"
    />
  </div>
</template>
