<script setup lang="ts">
import type { BreadcrumbItem } from '@nuxt/ui/components/Breadcrumb.vue.d.ts'
import type { DropdownMenuItem } from '@nuxt/ui/components/DropdownMenu.vue.d.ts'
import { computed, unref } from 'vue'
import { type TreeItem, TreeStatus } from '../../../types'
import { useStudio } from '../../../composables/useStudio'
import { findParentFromFsPath } from '../../../utils/tree'
import { folderLabel, rootNavKey, showStudioTabs } from '../../../utils/breadcrumb'
import { useElkedaiNav } from '../../../composables/useElkedaiNav'
import { useShell } from '../../../composables/useShell'
import { useI18n } from 'vue-i18n'

const { context, host } = useStudio()

/** Without tabs, Media is reached from the site's menu: "Content ›" leads back to the start of Content. */
const { backToStart } = useElkedaiNav()
/** Elkedai shell: the main nav is where you choose; the root crumb ("Inhoud") is only the start of the path, not a link. */
const shell = useShell()
const labelClass = 'cursor-default pointer-events-none'
const rootIsLabel = computed(() => shell.enabled.value && (host.meta.elkedai?.nav?.length ?? 0) > 0)
const { t } = useI18n()

const currentItem = computed(() => context.activeTree.value.currentItem.value)
const tree = computed(() => context.activeTree.value.root.value)

const items = computed<BreadcrumbItem[]>(() => {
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

  const allItems = [...contentCrumb, rootBreadcrumbItem, ...breadcrumbItems]

  // Handle ellipsis dropdown
  if (allItems.length > 3) {
    const firstItem = allItems[0]
    const lastItem = allItems[allItems.length - 1]
    const hiddenItems = allItems.slice(1, -1)

    const dropdownItems: DropdownMenuItem[] = hiddenItems.map(item => ({
      label: item.label,
      onSelect: item.onClick,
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
  <div class="flex items-center gap-1 overflow-hidden">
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
