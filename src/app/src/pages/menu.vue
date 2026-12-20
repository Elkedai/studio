<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import ShellCrumbRow from '../components/shell/ShellCrumbRow.vue'
import MenuTreeItems from '../components/menu/MenuTreeItems.vue'
import InputLink from '../components/form/input/InputLink.vue'
import { usePageTreeStudio } from '../composables/usePageTreeStudio'
import { usePageLinks } from '../composables/usePageLinks'
import { useElkedaiNav } from '../composables/useElkedaiNav'
import {
  addItems, dropTarget, itemLabel, keyboardTarget, moveItem, newMenuId, normalizeMenu, removeItem, updateItem,
  type MenuDirection, type MenuItem,
} from '../utils/menu-tree'
import { parsePageRef, searchPages, toPageRef } from '../utils/page-links'

// Elkedai fork: Navigatie → <menu> (nav action `{ type: 'menu', name }`). A site menu as a Statamic navigation tree:
// settings in content/navigation/<name>.yaml (title, max_depth), items in content/trees/navigation/<name>.yaml.
// Every change is saved as a Studio draft (dev: written to the file at once).
const route = useRoute()
const studio = usePageTreeStudio()
const { pages } = usePageLinks()
const { groups } = useElkedaiNav()

const name = computed(() => String(route.params.name ?? ''))
const treeFile = computed(() => `trees/navigation/${name.value}.yaml`)
const navLabel = computed(() => {
  for (const group of groups) {
    for (const item of group.items) {
      const found = [item, ...(item.children ?? [])].find(i => i.action?.type === 'menu' && i.action.name === name.value)
      if (found) return found.label
    }
  }
  return name.value
})

const title = ref('')
const maxDepth = ref(2)
const tree = ref<MenuItem[]>([])
const loaded = ref(false)
const loadError = ref('')

async function load() {
  loaded.value = false
  loadError.value = ''
  try {
    const [settings, data] = await Promise.all([
      studio.getData(`navigation/${name.value}.yaml`),
      studio.getData(treeFile.value),
    ])
    title.value = typeof settings?.title === 'string' ? settings.title : navLabel.value
    const depth = Number(settings?.max_depth)
    maxDepth.value = Number.isInteger(depth) && depth > 0 ? depth : 2
    tree.value = normalizeMenu(data?.tree)
  }
  catch (error) {
    loadError.value = (error as Error).message
  }
  loaded.value = true
}
watch(name, load, { immediate: true })

const panel = ref<HTMLElement>()
const status = ref('')
const statusEl = ref<HTMLElement>()
async function announce(message: string, focus = false) {
  status.value = ''
  await nextTick()
  status.value = message
  if (focus) {
    await nextTick()
    statusEl.value?.focus()
  }
}

/** Saves the new tree as a draft; on failure the old one comes back. */
async function save(update: MenuItem[], message: string) {
  // Plain data for the draft: Vue proxies cannot be structured-cloned.
  const next = JSON.parse(JSON.stringify(update)) as MenuItem[]
  const previous = tree.value
  tree.value = next
  try {
    if (!await studio.getData(treeFile.value)) await studio.createFile(treeFile.value, 'tree: []\n')
    await studio.updateData(treeFile.value, data => ({ ...data, tree: next }))
    await announce(message)
    return true
  }
  catch (error) {
    tree.value = previous
    await announce(`Opslaan mislukt: ${(error as Error).message}`, true)
    return false
  }
}

const labelOf = (item: MenuItem) => itemLabel(item, pages.value).label

// Submenus start collapsed; nesting an item opens its new parent so it stays in view.
const expanded = ref<string[]>([])
function toggle(item: MenuItem) {
  expanded.value = expanded.value.includes(item.id) ? expanded.value.filter(id => id !== item.id) : [...expanded.value, item.id]
}
function expand(id: string | null) {
  if (id && !expanded.value.includes(id)) expanded.value = [...expanded.value, id]
}
function parentOf(items: MenuItem[], id: string, parent: string | null = null): string | null {
  for (const item of items) {
    if (item.id === id) return parent
    const found = parentOf(item.children ?? [], id, item.id)
    if (found !== null) return found
  }
  return null
}

// Moving: arrow keys, the ⋮ menu, or drag and drop.
function position(id: string): string {
  const walk = (items: MenuItem[], level: number): string | null => {
    for (const [index, item] of items.entries()) {
      if (item.id === id) return `positie ${index + 1} van ${items.length}, niveau ${level}`
      const inner = walk(item.children ?? [], level + 1)
      if (inner) return inner
    }
    return null
  }
  return walk(tree.value, 1) ?? ''
}

async function apply(item: MenuItem, next: MenuItem[] | string) {
  if (typeof next === 'string') {
    await announce(next)
    return
  }
  const previous = tree.value
  tree.value = next
  const where = position(item.id)
  tree.value = previous
  expand(parentOf(next, item.id))
  if (await save(next, `${labelOf(item)} staat nu op ${where}.`)) {
    // Keep the keyboard on the moved item (Studio renders in a shadow root: search from this panel).
    await nextTick()
    panel.value?.querySelector<HTMLElement>(`[data-menu-handle="${item.id}"]`)?.focus()
  }
}

async function onMove(item: MenuItem, direction: MenuDirection) {
  const target = keyboardTarget(tree.value, item.id, direction)
  if (!target) {
    await announce(`${labelOf(item)} kan niet verder ${{ up: 'omhoog', down: 'omlaag', left: 'naar links', right: 'naar rechts' }[direction]}.`)
    return
  }
  await apply(item, moveItem(tree.value, item.id, target, maxDepth.value))
}

const dragging = ref<MenuItem | null>(null)
const dropHint = ref<{ id: string, position: 'before' | 'after' | 'inside' } | null>(null)
async function onDrop() {
  const item = dragging.value
  const hint = dropHint.value
  dragging.value = null
  dropHint.value = null
  if (!item || !hint) return
  const target = dropTarget(tree.value, item.id, hint.id, hint.position)
  if (target) await apply(item, moveItem(tree.value, item.id, target, maxDepth.value))
}

// Removing
const removeTarget = ref<MenuItem | null>(null)
async function confirmRemove() {
  const item = removeTarget.value
  removeTarget.value = null
  if (!item) return
  const children = item.children?.length ? ` met ${item.children.length} subitem${item.children.length === 1 ? '' : 's'}` : ''
  await save(removeItem(tree.value, item.id), `${labelOf(item)}${children} is uit het menu gehaald.`)
}

// Adding pages (several at once)
const pagesOpen = ref(false)
const pageQuery = ref('')
const picked = ref<string[]>([])
const pageResults = computed(() => searchPages(pageQuery.value, pages.value, 500))
function openPages() {
  pageQuery.value = ''
  picked.value = []
  pagesOpen.value = true
}
async function addPages() {
  const items = picked.value.map(pageId => ({ id: newMenuId(), entry: pageId }))
  pagesOpen.value = false
  if (!items.length) return
  await save(addItems(tree.value, items), `${items.length === 1 ? '1 pagina' : `${items.length} pagina's`} toegevoegd onderaan het menu.`)
}

// Adding or editing an item (text, link, new tab)
const editOpen = ref(false)
const editing = ref<MenuItem | null>(null)
const form = reactive({ title: '', link: '', newTab: false })
const formErrors = reactive({ title: '', link: '' })
const editPageTitle = computed(() => {
  const ref = parsePageRef(form.link)
  return ref ? pages.value.find(page => page.pageId === ref.pageId)?.title ?? '' : ''
})
function openLink() {
  editing.value = null
  Object.assign(form, { title: '', link: '', newTab: false })
  Object.assign(formErrors, { title: '', link: '' })
  editOpen.value = true
}
function openEdit(item: MenuItem) {
  editing.value = item
  Object.assign(form, { title: item.title ?? '', link: item.entry ? toPageRef(item.entry) : item.url ?? '', newTab: Boolean(item.new_tab) })
  Object.assign(formErrors, { title: '', link: '' })
  editOpen.value = true
}
async function submitEdit() {
  Object.assign(formErrors, { title: '', link: '' })
  const ref = parsePageRef(form.link)
  if (!form.link.trim()) formErrors.link = 'Kies een pagina of vul een adres in.'
  if (!ref && !form.title.trim()) formErrors.title = 'Een link zonder pagina heeft een tekst nodig.'
  if (formErrors.link || formErrors.title) return

  const target = ref ? { entry: ref.pageId } : { url: form.link.trim() }
  const patch = { ...target, title: form.title, new_tab: form.newTab }
  editOpen.value = false
  if (editing.value) {
    await save(updateItem(tree.value, editing.value.id, patch), `${form.title.trim() || editPageTitle.value || form.link} is bijgewerkt.`)
  }
  else {
    const item: MenuItem = { id: newMenuId(), ...target }
    const added = updateItem([item], item.id, patch)
    await save(addItems(tree.value, added), `${form.title.trim() || editPageTitle.value} toegevoegd onderaan het menu.`)
  }
}
</script>

<template>
  <div
    ref="panel"
    class="h-full flex flex-col"
  >
    <ShellCrumbRow>
      <span class="text-sm font-medium text-highlighted px-1">{{ title || navLabel }}</span>
    </ShellCrumbRow>

    <div class="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-base font-semibold text-highlighted">
            {{ title || navLabel }}
          </h2>
          <p class="text-sm text-muted">
            {{ maxDepth > 1 ? `Sleep om te ordenen en te nesten (maximaal ${maxDepth} niveaus).` : 'Sleep om te ordenen. Dit menu heeft geen submenu\'s.' }}
          </p>
        </div>
      </div>
      <div class="flex gap-2">
        <UButton
          icon="i-lucide-file-plus"
          label="Pagina"
          aria-label="Pagina's toevoegen"
          @click="openPages"
        />
        <UButton
          color="neutral"
          variant="outline"
          icon="i-lucide-link"
          label="Link"
          aria-label="Link toevoegen"
          @click="openLink"
        />
      </div>

      <p
        id="elk-menu-move-help"
        class="sr-only"
      >
        Pijltjestoetsen omhoog en omlaag verplaatsen het item, rechts zet het onder het item erboven, links haalt het
        eruit. Of gebruik het actiemenu.
      </p>
      <p
        ref="statusEl"
        role="status"
        tabindex="-1"
        :class="status ? 'text-sm rounded-md border border-default bg-muted px-3 py-2 text-highlighted' : 'sr-only'"
      >
        {{ status }}
      </p>

      <p
        v-if="loadError"
        role="alert"
        class="text-sm text-error"
      >
        {{ loadError }}
      </p>
      <p
        v-else-if="!loaded"
        class="text-sm text-muted"
      >
        Menu laden…
      </p>
      <p
        v-else-if="!tree.length"
        class="text-sm text-muted"
      >
        Dit menu is nog leeg. Voeg een pagina of link toe.
      </p>
      <nav
        v-else
        :aria-label="`${title || navLabel} bewerken`"
        @dragleave.self="dropHint = null"
      >
        <MenuTreeItems
          :items="tree"
          :pages="pages"
          :depth="1"
          :max-depth="maxDepth"
          :dragging="dragging?.id ?? null"
          :drop-hint="dropHint"
          :expanded="expanded"
          @toggle="toggle"
          @edit="openEdit"
          @remove="(item: MenuItem) => (removeTarget = item)"
          @move="onMove"
          @drag-start="(item: MenuItem) => (dragging = item)"
          @drag-over="(item: MenuItem, p: 'before' | 'after' | 'inside') => (dropHint = { id: item.id, position: p })"
          @drop="onDrop"
          @drag-end="dragging = null; dropHint = null"
        />
      </nav>
    </div>

    <UModal
      v-model:open="pagesOpen"
      title="Pagina's toevoegen"
      description="Kies een of meer pagina's. Ze komen onderaan het menu; sleep ze daarna naar hun plek."
    >
      <template #body>
        <div class="flex flex-col gap-3">
          <UFormField label="Zoeken">
            <UInput
              v-model="pageQuery"
              icon="i-lucide-search"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
          <fieldset class="max-h-80 overflow-y-auto rounded-md border border-default">
            <legend class="sr-only">
              Pagina's
            </legend>
            <label
              v-for="page in pageResults"
              :key="page.pageId"
              class="flex items-start gap-3 px-3 py-2 border-b border-default last:border-b-0 cursor-pointer hover:bg-elevated"
            >
              <input
                v-model="picked"
                type="checkbox"
                :value="page.pageId"
                class="mt-1 size-4 accent-[var(--ui-primary)]"
              >
              <span class="flex flex-col">
                <span class="text-sm font-medium text-highlighted">{{ page.title }}</span>
                <span class="text-xs text-muted">{{ page.path }}</span>
              </span>
            </label>
            <p
              v-if="!pageResults.length"
              class="px-3 py-2 text-sm text-muted"
            >
              Geen pagina gevonden.
            </p>
          </fieldset>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            color="neutral"
            variant="ghost"
            label="Annuleren"
            @click="pagesOpen = false"
          />
          <UButton
            :label="picked.length ? `Toevoegen (${picked.length})` : 'Toevoegen'"
            :disabled="!picked.length"
            @click="addPages"
          />
        </div>
      </template>
    </UModal>

    <UModal
      v-model:open="editOpen"
      :title="editing ? 'Menu-item bewerken' : 'Link toevoegen'"
      description="Een pagina-item toont de titel van de pagina, tenzij je een eigen tekst invult."
    >
      <template #body>
        <form
          id="elk-menu-item-form"
          class="flex flex-col gap-4"
          novalidate
          @submit.prevent="submitEdit"
        >
          <UFormField
            label="Link"
            :error="formErrors.link || undefined"
            required
          >
            <InputLink v-model="form.link" />
          </UFormField>
          <UFormField
            label="Tekst"
            :description="editPageTitle ? `Leeg laten: ${editPageTitle}` : undefined"
            :error="formErrors.title || undefined"
          >
            <UInput
              v-model="form.title"
              autocomplete="off"
              class="w-full"
            />
          </UFormField>
          <UCheckbox
            v-model="form.newTab"
            label="Opent in een nieuw tabblad"
          />
        </form>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            color="neutral"
            variant="ghost"
            label="Annuleren"
            @click="editOpen = false"
          />
          <UButton
            type="submit"
            form="elk-menu-item-form"
            :label="editing ? 'Opslaan' : 'Toevoegen'"
          />
        </div>
      </template>
    </UModal>

    <UModal
      :open="!!removeTarget"
      title="Uit het menu halen?"
      :description="removeTarget ? `${labelOf(removeTarget)}${removeTarget.children?.length ? ' en de subitems eronder' : ''} verdwijnt uit dit menu. De pagina zelf blijft bestaan.` : ''"
      @update:open="(value: boolean) => !value && (removeTarget = null)"
    >
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            color="neutral"
            variant="ghost"
            label="Annuleren"
            @click="removeTarget = null"
          />
          <UButton
            color="error"
            label="Uit menu halen"
            @click="confirmRemove"
          />
        </div>
      </template>
    </UModal>
  </div>
</template>
