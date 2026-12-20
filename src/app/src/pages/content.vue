<script setup lang="ts">
import ShellCrumbRow from '../components/shell/ShellCrumbRow.vue'
import { computed, watch } from 'vue'
import { useStudio } from '../composables/useStudio'
import { StudioItemActionId, TreeStatus, StudioFeature } from '../types'
import { indexFirst } from '../utils/tree'
import { useShell } from '../composables/useShell'
import { useElkedaiNav } from '../composables/useElkedaiNav'

const { context, documentTree, host } = useStudio()

// Elkedai fork: grouped navigation (studio.elkedai.nav) on the start screen, instead of the folder/file lists.
const hasNav = (host.meta.elkedai?.nav?.length ?? 0) > 0
// Elkedai shell: the main sidebar is the navigation, so the start screen only points there.
const shell = useShell()
// Elkedai fork: page tree (studio.elkedai.pageTree) instead of the file list in the pages folder and in every
// sortable collection (pageTree.collections). Holds the folder shown, or null.
const treeRoots = computed(() => {
  const options = host.meta.elkedai?.pageTree
  return options ? [options.root ?? 'pages', ...(options.collections ?? []).map(c => c.root)] : []
})
const pageTreeRoot = computed(() => currentTreeItem.value.type === 'directory' && treeRoots.value.includes(currentTreeItem.value.fsPath)
  ? currentTreeItem.value.fsPath
  : null)
const showPageTree = computed(() => pageTreeRoot.value !== null)

const folderTree = computed(() => (documentTree.current.value || []).filter(f => f.type === 'directory'))
const fileTree = computed(() => indexFirst((documentTree.current.value || []).filter(f => f.type === 'file')))

const currentTreeItem = computed(() => documentTree.currentItem.value)
const showItemActions = computed(() => !showPageTree.value
  && !(hasNav && shell.enabled.value && currentTreeItem.value.type === 'root')
  && !(Object.keys(host.meta.elkedai ?? {}).length && currentTreeItem.value.type === 'file'))
const currentDraftItem = computed(() => documentTree.draft.current.value)

const showFolderForm = computed(() => {
  return context.actionInProgress.value?.id === StudioItemActionId.CreateDocumentFolder
    || (
      context.actionInProgress.value?.id === StudioItemActionId.RenameItem
      && context.actionInProgress.value?.item?.type === 'directory'
    )
})

const showFileForm = computed(() => {
  return context.actionInProgress.value?.id === StudioItemActionId.CreateDocument
    || (
      context.actionInProgress.value?.id === StudioItemActionId.RenameItem
      && context.actionInProgress.value?.item?.type === 'file')
})

// Elkedai shell: the Content root is no place of its own (the main nav is), so it opens the nav's first item.
const shellRoot = computed(() => hasNav && shell.enabled.value && currentTreeItem.value.type === 'root')
const { openFirst } = useElkedaiNav()
watch(() => shellRoot.value && !showFolderForm.value && !showFileForm.value, (atRoot) => {
  if (atRoot) openFirst()
}, { immediate: true })
</script>

<template>
  <div class="h-full flex flex-col">
    <ShellCrumbRow>
      <ItemBreadcrumb />
      <!-- The folder actions would rename or delete the pages folder itself: not in the page tree.
           Elkedai: no actions in the page editor either; files are managed from their list or the page tree. -->
      <template
        v-if="showItemActions"
        #actions
      >
        <ItemActionsToolbar />
      </template>
    </ShellCrumbRow>

    <div class="flex-1 relative">
      <div
        v-if="documentTree.draft.isLoading.value"
        class="absolute inset-0 bg-primary/3 animate-pulse z-10 pointer-events-none"
      />
      <template v-else>
        <ContentEditor
          v-if="currentTreeItem.type === 'file' && currentDraftItem"
          :draft-item="currentDraftItem!"
          :read-only="currentTreeItem.status === TreeStatus.Deleted"
        />
        <div
          v-else
          class="flex flex-col p-4"
        >
          <p
            v-if="hasNav && shell.enabled.value && currentTreeItem.type === 'root' && !showFolderForm && !showFileForm"
            class="px-2 py-6 text-sm text-muted"
          >
            Kies links in het menu wat je wilt bewerken.
          </p>
          <ContentElkedaiNav v-else-if="hasNav && currentTreeItem.type === 'root' && !showFolderForm && !showFileForm" />
          <ContentPageTree v-else-if="pageTreeRoot" :key="pageTreeRoot" :root="pageTreeRoot" />
          <template v-else>
            <div v-if="folderTree?.length > 0 || showFolderForm">
              <div class="flex items-center gap-1 mb-3">
                <UIcon
                  name="i-lucide-folder"
                  class="size-3.5 text-muted"
                />
                <h3 class="text-xs uppercase tracking-wider text-muted">
                  {{ $t('studio.headings.directories') }}
                </h3>
                <UBadge
                  v-if="folderTree?.length > 0"
                  :label="folderTree.length.toString()"
                  color="neutral"
                  variant="soft"
                  size="xs"
                />
                <div class="flex-1 h-px bg-border ml-2" />
              </div>
              <ItemTree
                class="mb-6"
                :tree="folderTree"
                :show-form="showFolderForm"
                :feature="StudioFeature.Content"
              />
            </div>
            <div v-if="fileTree?.length > 0 || showFileForm">
              <div class="flex items-center gap-1 mb-3">
                <UIcon
                  name="i-lucide-file"
                  class="size-3.5 text-muted"
                />
                <h3 class="text-xs uppercase tracking-wider text-muted">
                  {{ $t('studio.headings.files') }}
                </h3>
                <UBadge
                  v-if="fileTree?.length > 0"
                  :label="fileTree.length.toString()"
                  color="neutral"
                  variant="soft"
                  size="xs"
                />
                <div class="flex-1 h-px bg-border ml-2" />
              </div>
              <ItemTree
                :tree="fileTree"
                :show-form="showFileForm"
                :feature="StudioFeature.Content"
              />
            </div>
          </template>
        </div>
      </template>
    </div>
  </div>
</template>
