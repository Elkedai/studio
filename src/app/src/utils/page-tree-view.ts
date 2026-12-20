/**
 * Elkedai fork: Statamic-style page tree, shown when the `pages` folder is open (ContentPageTree.vue,
 * enabled with `studio.elkedai.pageTree`). Drag a handle (or use the arrow keys on it) to reorder and nest pages;
 * nesting sets the URL. Each page has an actions menu (⋮, also opened by clicking the handle): edit, change URL,
 * delete, move. A search field filters the tree. Moves are planned by utils/page-tree.ts and applied as Studio
 * drafts via composables/usePageTreeStudio.ts. Built as plain DOM (ported as-is from the site).
 */
import {
  buildPageTree, canMove, dropTarget, filterTree, findProblems, keyboardTarget, mergeRedirects, newPage, planDelete,
  planMove, planRenameSlug, slugify,
  type MovePlan, type MoveTarget, type PageFile, type PageNode, type PageOrder, type Redirect, type TreeLayout,
} from './page-tree'
import type { TreeItem } from '../types'
import { withPageId } from './page-id'

/** What the page tree needs from Studio (implemented by composables/usePageTreeStudio.ts). */
export interface PageTreeStudio {
  /** Current content tree items. */
  root(): TreeItem[]
  rename(list: { fsPath: string, newFsPath: string }[]): Promise<void>
  open(fsPath: string): Promise<void>
  /** Parsed document from the preview database (includes unpublished drafts). */
  getData(fsPath: string): Promise<Record<string, unknown> | undefined>
  /** Removes files as drafts (dev: deleted from disk at once). */
  remove(fsPaths: string[]): Promise<void>
  /** Creates a Markdown file as a draft (dev: written to disk at once), like Studio's own "New file". */
  createFile(fsPath: string, content: string): Promise<void>
  /** Changes a data file (e.g. redirects.yml) as a draft. */
  updateData(fsPath: string, change: (data: Record<string, unknown>) => Record<string, unknown>): Promise<void>
}

export interface PageTreeOptions {
  /** Pages that cannot be nested, renamed or deleted (by slug), e.g. `['index', 'blog']`. */
  lockedPages: string[]
  /** Top-level slugs the site uses itself (e.g. `cms` for the login): no page may take them. */
  reservedSlugs?: string[]
  /** Data file (content/<file>) with a `redirects: [{ from, to }]` list for the 301s of changed URLs. */
  redirectsFile: string
  /** New pages carry a fresh frontmatter `pageId` (`elkedai.pageIds`). */
  pageIds?: boolean
  /** Folder of the pages, relative to the content root (default `pages`; e.g. `collections/pages/nl`). */
  root?: string
  /** Data file (content/<file>) with the page order, `tree: [slug | { slug: [...] }]` (Statamic-style tree). Set:
   *  file names carry no number and a move only rewrites this file. Unset: numeric prefixes in the file names. */
  orderFile?: string
  /** URL prefix of the entries (a collection such as `/diensten`); default '' (pages, with Home). */
  base?: string
  /** A flat list: pages cannot be nested (a collection). */
  flat?: boolean
}

type DropPosition = 'before' | 'after' | 'inside'

type Direction = 'up' | 'down' | 'left' | 'right'

const KEYS: Record<string, Direction> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
}

/** Single-pointer alternative to dragging (WCAG 2.5.7), also usable in screen-reader browse mode. */
const MENU_ACTIONS: { direction: Direction, label: string }[] = [
  { direction: 'up', label: 'Omhoog' },
  { direction: 'down', label: 'Omlaag' },
  { direction: 'right', label: 'Onder de pagina erboven' },
  { direction: 'left', label: 'Een niveau terug' },
]

const GRIP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>'
const HOME = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>'
const MORE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.75"/><circle cx="12" cy="12" r="1.75"/><circle cx="12" cy="19" r="1.75"/></svg>'
const LOCK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'

export interface PageTreeView {
  element: HTMLElement
  refresh(): Promise<void>
  /** Re-renders when Studio's page files changed since the last render (renames settle, files added elsewhere). */
  sync(): void
}

/** Starter content of a new page: same shape as the example pages (title + text section). */
function pageTemplate(title: string, pageIds = false): string {
  const content = `---\ntitle: ${JSON.stringify(title)}\n---\n\n::text-section\nSchrijf hier de tekst van deze pagina.\n\n#title\n${title.replace(/\n/g, ' ')}\n::\n`
  return pageIds ? withPageId(content) : content
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]!)
}

function pageFiles(items: TreeItem[]): string[] {
  return items.flatMap(item => item.type === 'directory'
    ? pageFiles(item.children ?? [])
    : item.fsPath.endsWith('.md') ? [item.fsPath] : [])
}

function findNode(nodes: PageNode[], id: string): PageNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node
    const found = findNode(node.children, id)
    if (found) return found
  }
}

function allRoutes(nodes: PageNode[]): string[] {
  return nodes.flatMap(n => [n.route, ...allRoutes(n.children)])
}

/** Drops redirects to deleted routes (they would end in a 404). Returns an error for the editor, or null. */
export async function dropRedirectsTo(studio: Pick<PageTreeStudio, 'updateData'>, redirectsFile: string, routes: string[]): Promise<string | null> {
  try {
    await studio.updateData(redirectsFile, (data) => {
      const existing = Array.isArray(data.redirects) ? data.redirects as Redirect[] : []
      return { ...data, redirects: existing.filter(r => !routes.includes(r.to)) }
    })
    return null
  }
  catch {
    return 'Pagina verwijderd, maar de doorverwijzing is niet opgeruimd. Controleer Doorverwijzingen.'
  }
}

/** Tree item at `fsPath` (folders are nested: `collections` → `collections/pages` → …). */
function findItem(items: TreeItem[], fsPath: string): TreeItem | undefined {
  for (const item of items) {
    if (item.fsPath === fsPath) return item
    if (item.type === 'directory' && fsPath.startsWith(`${item.fsPath}/`)) return findItem(item.children ?? [], fsPath)
  }
}

export function createPageTree(studio: PageTreeStudio, { lockedPages, reservedSlugs = [], redirectsFile, pageIds = false, root = 'pages', orderFile, base = '', flat = false }: PageTreeOptions): PageTreeView {
  let tree: PageNode[] = []
  let treeLayout: TreeLayout = { root, order: orderFile ? [] : null, base, flat }
  let problems: string[] = []
  let busy = false
  let suppressClick = false
  let signature = ''
  let drag: { id: string, startY: number, active: boolean, over?: { id: string, position: DropPosition }, valid: boolean } | null = null
  const currentSignature = () => pageFiles(studio.root()).join('|')

  const element = document.createElement('section')
  element.className = 'elk-tree'
  element.setAttribute('data-elkedai-tree', '')
  element.setAttribute('aria-labelledby', 'elk-tree-title')
  element.innerHTML = `
    <div class="elk-tree__head">
      <h2 class="elk-tree__title" id="elk-tree-title">Paginastructuur</h2>
      <button type="button" class="elk-tree__add" aria-expanded="false" aria-controls="elk-tree-new">+ Nieuwe pagina</button>
    </div>
    <form class="elk-tree__new" id="elk-tree-new" hidden novalidate>
      <label class="elk-tree__new-label" for="elk-tree-new-title">Titel van de nieuwe pagina</label>
      <input class="elk-tree__new-input" id="elk-tree-new-title" type="text" autocomplete="off" aria-describedby="elk-tree-new-hint elk-tree-new-error">
      <p class="elk-tree__new-hint" id="elk-tree-new-hint">Komt onderaan op het hoogste niveau; daarna kun je hem verplaatsen.</p>
      <p class="elk-tree__new-error" id="elk-tree-new-error"></p>
      <div class="elk-tree__new-actions">
        <button type="submit" class="elk-tree__new-submit">Aanmaken</button>
        <button type="button" class="elk-tree__new-cancel">Annuleren</button>
      </div>
    </form>
    <div class="elk-tree__search">
      <label class="elk-tree__sr-only" for="elk-tree-search">Zoek een pagina</label>
      <input class="elk-tree__search-input" id="elk-tree-search" type="search" placeholder="Zoek op titel of adres" autocomplete="off">
    </div>
    <p class="elk-tree__help" id="elk-tree-help">Sleep een pagina aan de greep, of open het menu (⋮) om te verplaatsen, het adres te wijzigen of te verwijderen. Op de greep werken ook de pijltjestoetsen: omhoog en omlaag verplaatsen, rechts zet onder de pagina erboven, links een niveau terug. De plek bepaalt het adres.</p>
    <p class="elk-tree__error" role="alert"></p>
    <div class="elk-tree__problems" hidden>
      <p class="elk-tree__problems-title">Verplaatsen kan pas als dit is opgelost:</p>
      <ul></ul>
    </div>
    <ul class="elk-tree__list" role="list"></ul>
    <p class="elk-tree__empty" hidden>Geen pagina's gevonden.</p>
    <div class="elk-tree__indicator" aria-hidden="true"></div>
    <p class="elk-tree__status" aria-live="polite"></p>`
  const list = element.querySelector<HTMLElement>('.elk-tree__list')!
  const status = element.querySelector<HTMLElement>('.elk-tree__status')!
  const error = element.querySelector<HTMLElement>('.elk-tree__error')!
  const indicator = element.querySelector<HTMLElement>('.elk-tree__indicator')!
  const problemsBox = element.querySelector<HTMLElement>('.elk-tree__problems')!
  const menu = document.createElement('div')
  menu.className = 'elk-tree__menu'
  menu.id = 'elk-tree-menu'
  menu.setAttribute('role', 'group')
  let menuFor: string | null = null
  let menuTrigger: HTMLElement | null = null
  // Inline panel under a row: change-URL form or delete confirmation.
  const panel = document.createElement('div')
  panel.className = 'elk-tree__panel'
  let panelFor: string | null = null
  const searchInput = element.querySelector<HTMLInputElement>('.elk-tree__search-input')!
  const emptyMessage = element.querySelector<HTMLElement>('.elk-tree__empty')!

  // New page: title → pages/<next>.<slug>.md on the top level, then Studio's editor opens.
  const addButton = element.querySelector<HTMLButtonElement>('.elk-tree__add')!
  const newForm = element.querySelector<HTMLFormElement>('.elk-tree__new')!
  const newInput = element.querySelector<HTMLInputElement>('.elk-tree__new-input')!
  const newHint = element.querySelector<HTMLElement>('.elk-tree__new-hint')!
  const newError = element.querySelector<HTMLElement>('.elk-tree__new-error')!
  const defaultHint = newHint.textContent!
  const setNewError = (message: string) => {
    newError.textContent = message
    if (message) newInput.setAttribute('aria-invalid', 'true')
    else newInput.removeAttribute('aria-invalid')
  }
  const toggleNewForm = (open: boolean) => {
    newForm.hidden = !open
    addButton.setAttribute('aria-expanded', String(open))
    if (open) {
      newInput.value = ''
      newHint.textContent = defaultHint
      setNewError('')
      newInput.focus()
    }
    else addButton.focus()
  }
  addButton.addEventListener('click', () => toggleNewForm(newForm.hidden !== false))
  element.querySelector('.elk-tree__new-cancel')!.addEventListener('click', () => toggleNewForm(false))
  newForm.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      toggleNewForm(false)
    }
  })
  newInput.addEventListener('input', () => {
    setNewError('')
    const planned = newInput.value.trim() ? newPage(tree, newInput.value, reservedSlugs, treeLayout) : null
    newHint.textContent = planned && typeof planned !== 'string' ? `${defaultHint} Adres: ${planned.route}` : defaultHint
  })
  newForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (busy) return
    const title = newInput.value.trim()
    const planned = newPage(tree, title, reservedSlugs, treeLayout)
    if (typeof planned === 'string') {
      setNewError(planned)
      newInput.focus()
      return
    }
    busy = true
    element.setAttribute('aria-busy', 'true')
    try {
      await studio.createFile(planned.fsPath, pageTemplate(title, pageIds))
      if (planned.order) await writeOrder(planned.order)
      const start = performance.now()
      while (!pageFiles(studio.root()).includes(planned.fsPath) && performance.now() - start < 3000) {
        await new Promise(resolve => setTimeout(resolve, 100))
      }
      newForm.hidden = true
      addButton.setAttribute('aria-expanded', 'false')
      await refresh()
      announce(`${title} is aangemaakt op ${planned.route}.`)
      await studio.open(planned.fsPath)
    }
    catch (cause) {
      setNewError(`Aanmaken mislukt: ${cause instanceof Error ? cause.message : String(cause)}`)
      newInput.focus()
    }
    finally {
      busy = false
      element.removeAttribute('aria-busy')
    }
  })

  const announce = (message: string) => {
    status.textContent = ''
    // New text node so screen readers announce repeated messages too.
    requestAnimationFrame(() => (status.textContent = message))
  }
  const showError = (message: string) => (error.textContent = message)

  /** Writes the page order file (only with `orderFile`). */
  async function writeOrder(order: PageOrder) {
    if (!orderFile) return
    await studio.updateData(orderFile, data => ({ ...data, tree: order }))
  }

  async function load(): Promise<PageNode[]> {
    const pagesDir = findItem(studio.root(), root)
    const fsPaths = pageFiles(pagesDir?.children ?? [])
    if (orderFile) {
      const data = await studio.getData(orderFile)
      treeLayout = { root, order: Array.isArray(data?.tree) ? data.tree as PageOrder : [], base, flat }
    }
    const files: PageFile[] = await Promise.all(fsPaths.map(async (fsPath) => {
      const data = await studio.getData(fsPath)
      return { fsPath, title: typeof data?.title === 'string' ? data.title : undefined }
    }))
    problems = findProblems(files, treeLayout)
    return buildPageTree(files, lockedPages, treeLayout)
  }

  function renderNodes(nodes: PageNode[]): string {
    return nodes.map((node) => {
      const isHome = node.id === '/'
      const handle = isHome
        ? `<span class="elk-tree__home">${HOME}</span>`
        : `<button type="button" class="elk-tree__handle" data-handle="${escapeHtml(node.id)}" aria-label="Verplaats ${escapeHtml(node.title)}" aria-describedby="elk-tree-help">${GRIP}</button>`
      const more = isHome
        ? ''
        : `<button type="button" class="elk-tree__more" data-more="${escapeHtml(node.id)}" aria-label="Acties voor ${escapeHtml(node.title)}" aria-expanded="false" aria-controls="elk-tree-menu">${MORE}</button>`
      const lock = node.locked && !isHome
        ? `<span class="elk-tree__lock" role="img" aria-label="Vergrendeld: kan niet onder een andere pagina" title="Vergrendeld: kan niet onder een andere pagina">${LOCK}</span>`
        : ''
      const children = node.children.length ? `<ul class="elk-tree__list" role="list">${renderNodes(node.children)}</ul>` : ''
      return `<li data-li="${escapeHtml(node.id)}"><div class="elk-tree__row" data-id="${escapeHtml(node.id)}">${handle}<button type="button" class="elk-tree__open" data-open="${escapeHtml(node.fsPath)}">${escapeHtml(node.title)}</button>${lock}<span class="elk-tree__route">${escapeHtml(node.route)}</span>${more}</div>${children}</li>`
    }).join('')
  }

  function applyFilter() {
    const visible = filterTree(tree, searchInput.value)
    list.querySelectorAll<HTMLElement>('[data-li]').forEach((li) => {
      const hide = !!visible && !visible.has(li.dataset.li!)
      if (li.hidden !== hide) li.hidden = hide
    })
    emptyMessage.hidden = !visible || visible.size > 0
  }
  searchInput.addEventListener('input', () => {
    closeMenu(false)
    closePanel(false)
    applyFilter()
  })

  function render() {
    closeMenu(false)
    closePanel(false)
    list.innerHTML = renderNodes(tree)
    applyFilter()
    problemsBox.hidden = !problems.length
    const items = problemsBox.querySelector('ul')!
    items.replaceChildren(...problems.map((problem) => {
      const li = document.createElement('li')
      li.textContent = problem
      return li
    }))
  }

  async function refresh() {
    signature = currentSignature()
    try {
      tree = await load()
      render()
    }
    catch (cause) {
      showError(`Paginastructuur laden mislukt: ${cause instanceof Error ? cause.message : String(cause)}`)
    }
  }

  const handleFor = (id: string) => list.querySelector<HTMLElement>(`[data-handle="${CSS.escape(id)}"]`)

  const moreFor = (id: string) => list.querySelector<HTMLElement>(`[data-more="${CSS.escape(id)}"]`)
  const rowFor = (id: string) => list.querySelector<HTMLElement>(`.elk-tree__row[data-id="${CSS.escape(id)}"]`)

  function closeMenu(restoreFocus: boolean) {
    if (!menuFor) return
    moreFor(menuFor)?.setAttribute('aria-expanded', 'false')
    menu.remove()
    menuFor = null
    if (restoreFocus) menuTrigger?.focus()
    menuTrigger = null
  }

  function menuButton(label: string, reason: string | null, action: () => void, extraClass = ''): HTMLButtonElement {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = `elk-tree__menu-item ${extraClass}`.trim()
    button.textContent = label
    if (reason) {
      button.setAttribute('aria-disabled', 'true')
      button.title = reason
    }
    button.addEventListener('click', () => {
      if (reason) return announce(reason)
      closeMenu(false)
      action()
    })
    return button
  }

  function openMenu(id: string, trigger: HTMLElement) {
    const node = findNode(tree, id)
    const row = rowFor(id)
    if (!node || !row) return
    closeMenu(false)
    closePanel(false)
    menuFor = id
    menuTrigger = trigger
    menu.setAttribute('aria-label', `Acties voor ${node.title}`)
    const renameCheck = planRenameSlug(tree, id, `${node.slug}-x`, reservedSlugs, treeLayout)
    const deleteCheck = planDelete(tree, id)
    const separator = document.createElement('span')
    separator.className = 'elk-tree__menu-sep'
    separator.setAttribute('aria-hidden', 'true')
    menu.replaceChildren(
      menuButton('Bewerken', null, () => studio.open(node.fsPath)),
      menuButton('Adres wijzigen', renameCheck.ok ? null : renameCheck.reason, () => openRename(id)),
      menuButton('Verwijderen', deleteCheck.ok ? null : deleteCheck.reason, () => openDelete(id), 'elk-tree__menu-item--danger'),
      separator,
      ...MENU_ACTIONS.map(({ direction, label }) => {
        const target = keyboardTarget(tree, id, direction)
        const reason = target ? canMove(tree, id, target, reservedSlugs, treeLayout) : 'Die kant kan deze pagina niet op.'
        return menuButton(label, reason, () => move(id, target!))
      }),
    )
    row.after(menu)
    moreFor(id)?.setAttribute('aria-expanded', 'true')
    menu.querySelector<HTMLElement>('.elk-tree__menu-item:not([aria-disabled])')?.focus()
  }

  function closePanel(restoreFocus: boolean) {
    if (!panelFor) return
    const id = panelFor
    panel.remove()
    panel.replaceChildren()
    panelFor = null
    if (restoreFocus) (moreFor(id) ?? handleFor(id))?.focus()
  }

  function showPanel(id: string, content: HTMLElement) {
    closePanel(false)
    panelFor = id
    panel.replaceChildren(content)
    rowFor(id)?.after(panel)
  }

  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closePanel(true)
    }
  })

  function openRename(id: string) {
    const node = findNode(tree, id)!
    const parentRoute = node.route.slice(0, node.route.length - node.slug.length)
    const form = document.createElement('form')
    form.className = 'elk-tree__form'
    form.noValidate = true
    form.innerHTML = `
      <label class="elk-tree__form-label" for="elk-tree-slug">Adres van ${escapeHtml(node.title)}</label>
      <div class="elk-tree__slug"><span class="elk-tree__slug-prefix" aria-hidden="true">${escapeHtml(parentRoute)}</span><input class="elk-tree__form-input" id="elk-tree-slug" type="text" autocomplete="off" aria-describedby="elk-tree-slug-hint elk-tree-slug-error"></div>
      <p class="elk-tree__form-hint" id="elk-tree-slug-hint">Het oude adres stuurt automatisch door naar het nieuwe.</p>
      <p class="elk-tree__form-error" id="elk-tree-slug-error"></p>
      <div class="elk-tree__form-actions">
        <button type="submit" class="elk-tree__btn elk-tree__btn--primary">Opslaan</button>
        <button type="button" class="elk-tree__btn" data-cancel>Annuleren</button>
      </div>`
    const input = form.querySelector<HTMLInputElement>('input')!
    const hint = form.querySelector<HTMLElement>('.elk-tree__form-hint')!
    const errorText = form.querySelector<HTMLElement>('.elk-tree__form-error')!
    const baseHint = hint.textContent!
    input.value = node.slug
    const setError = (message: string) => {
      errorText.textContent = message
      if (message) input.setAttribute('aria-invalid', 'true')
      else input.removeAttribute('aria-invalid')
    }
    input.addEventListener('input', () => {
      setError('')
      const slug = slugify(input.value)
      hint.textContent = slug && slug !== node.slug ? `Nieuw adres: ${parentRoute}${slug}. ${baseHint}` : baseHint
    })
    form.querySelector('[data-cancel]')!.addEventListener('click', () => closePanel(true))
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (busy) return
      if (problems.length) return setError('Wijzigen kan pas als de meldingen hierboven zijn opgelost.')
      const plan = planRenameSlug(tree, id, input.value, reservedSlugs, treeLayout)
      if (!plan.ok) {
        setError(plan.reason)
        input.focus()
        return
      }
      if (!plan.renames.length) return closePanel(true)
      closePanel(false)
      await applyPlan(plan, id, 'Adres wijzigen', newId => `Adres van ${node.title} is nu ${newId}.`)
    })
    showPanel(id, form)
    input.focus()
    input.select()
  }

  function openDelete(id: string) {
    const node = findNode(tree, id)!
    const plan = planDelete(tree, id)
    if (!plan.ok) return announce(plan.reason)
    const extra = plan.fsPaths.length - 1
    const box = document.createElement('div')
    box.className = 'elk-tree__form elk-tree__confirm'
    box.setAttribute('role', 'group')
    box.setAttribute('aria-labelledby', 'elk-tree-confirm-text')
    box.innerHTML = `
      <p class="elk-tree__confirm-text" id="elk-tree-confirm-text"><strong>${escapeHtml(node.title)}</strong>${extra ? ` en ${extra} ${extra === 1 ? 'subpagina' : 'subpagina\'s'}` : ''} verwijderen?</p>
      <p class="elk-tree__form-hint">Het adres ${escapeHtml(node.route)} geeft daarna een 404. Na publiceren is dit niet terug te draaien.</p>
      <div class="elk-tree__form-actions">
        <button type="button" class="elk-tree__btn elk-tree__btn--danger" data-confirm>Verwijderen</button>
        <button type="button" class="elk-tree__btn" data-cancel>Annuleren</button>
      </div>`
    box.querySelector('[data-cancel]')!.addEventListener('click', () => closePanel(true))
    box.querySelector('[data-confirm]')!.addEventListener('click', async () => {
      closePanel(false)
      await deletePage(id, plan.fsPaths, plan.routes, plan.order)
    })
    showPanel(id, box)
    box.querySelector<HTMLElement>('[data-cancel]')!.focus()
  }

  async function deletePage(id: string, fsPaths: string[], routes: string[], order: PageOrder) {
    if (busy) return
    const node = findNode(tree, id)!
    busy = true
    element.setAttribute('aria-busy', 'true')
    showError('')
    try {
      await studio.remove(fsPaths)
      const orderError = await writeOrder(order).then(() => null, () => 'Pagina verwijderd, maar de paginavolgorde is niet bijgewerkt.')
      const redirectError = await dropRedirectsTo(studio, redirectsFile, routes) ?? orderError
      const start = performance.now()
      while (pageFiles(studio.root()).some(f => fsPaths.includes(f)) && performance.now() - start < 3000) {
        await new Promise(resolve => setTimeout(resolve, 100))
      }
      await refresh()
      announce(`${node.title} is verwijderd.`)
      if (redirectError) showError(redirectError)
    }
    catch (cause) {
      showError(`Verwijderen mislukt: ${cause instanceof Error ? cause.message : String(cause)}`)
      await refresh()
    }
    finally {
      busy = false
      element.removeAttribute('aria-busy')
      ;(list.querySelector<HTMLElement>('[data-handle]') ?? searchInput).focus()
    }
  }

  menu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeMenu(true)
    }
  })
  menu.addEventListener('focusout', (event) => {
    const next = event.relatedTarget as Node | null
    if (menuFor && next && !menu.contains(next) && next !== menuTrigger) closeMenu(false)
  })

  function sync() {
    if (busy || drag || currentSignature() === signature) return
    const focused = (element.getRootNode() as ShadowRoot | Document).activeElement as HTMLElement | null
    const focusedHandle = focused?.dataset.handle
    refresh().then(() => {
      if (focusedHandle) list.querySelector<HTMLElement>(`[data-handle="${CSS.escape(focusedHandle)}"]`)?.focus()
    })
  }

  function describePosition(nodes: PageNode[], id: string): string {
    const node = findNode(nodes, id)
    if (!node) return ''
    const parent = (function find(list: PageNode[], parent: PageNode | null): PageNode | null | undefined {
      for (const n of list) {
        if (n.id === id) return parent
        const found = find(n.children, n)
        if (found !== undefined) return found
      }
      return undefined
    })(nodes, null)
    const siblings = parent ? parent.children : nodes.filter(n => n.id !== '/')
    const position = `positie ${siblings.findIndex(n => n.id === id) + 1} van ${siblings.length}`
    return parent
      ? `${node.title} staat nu onder ${parent.title}, ${position}. Adres: ${node.route}`
      : `${node.title} staat nu op het hoogste niveau, ${position}. Adres: ${node.route}`
  }

  async function move(id: string, target: MoveTarget) {
    if (busy) return
    if (problems.length) return showError('Verplaatsen kan pas als de meldingen hierboven zijn opgelost.')
    const reason = canMove(tree, id, target, reservedSlugs, treeLayout)
    if (reason) return announce(reason)
    const plan = planMove(tree, id, target, reservedSlugs, treeLayout)
    if (!plan.ok) return announce(plan.reason)
    if (!plan.renames.length && !plan.order) return
    await applyPlan(plan, id, 'Verplaatsen', newId => describePosition(tree, newId))
  }

  /** Applies renames one by one (rollback on failure), then redirects; refocuses the page's handle. */
  async function applyPlan(plan: Extract<MovePlan, { ok: true }>, id: string, verb: string, describe: (newId: string) => string) {
    busy = true
    element.setAttribute('aria-busy', 'true')
    showError('')
    const applied: typeof plan.renames = []
    try {
      for (const rename of plan.renames) {
        await studio.rename([rename])
        applied.push(rename)
      }
    }
    catch (cause) {
      // Roll back what was applied, newest first; never draft.revert (it would drop unpublished edits).
      const stuck: string[] = []
      for (const rename of applied.reverse()) {
        await studio.rename([{ fsPath: rename.newFsPath, newFsPath: rename.fsPath }]).catch(() => stuck.push(rename.newFsPath))
      }
      const message = cause instanceof Error ? cause.message : String(cause)
      showError(stuck.length
        ? `${verb} mislukt: ${message}. Terugzetten lukte niet voor ${stuck.join(', ')}: controleer deze bestanden.`
        : `${verb} mislukt: ${message}. Er is niets veranderd.`)
      await refresh()
      busy = false
      element.removeAttribute('aria-busy')
      handleFor(id)?.focus()
      return
    }

    if (plan.order) {
      try {
        await writeOrder(plan.order)
      }
      catch (cause) {
        showError(`${verb}: de paginavolgorde is niet opgeslagen: ${cause instanceof Error ? cause.message : String(cause)}.`)
      }
    }

    if (plan.redirects.length) {
      const changed = new Map(plan.redirects.map(r => [r.from, r.to]))
      const liveRoutes = allRoutes(tree).map(route => changed.get(route) ?? route)
      try {
        await studio.updateData(redirectsFile, (data) => {
          const existing = Array.isArray(data.redirects) ? data.redirects as Redirect[] : []
          return { ...data, redirects: mergeRedirects(existing, plan.redirects, liveRoutes) }
        })
      }
      catch (cause) {
        showError(`Gelukt, maar de doorverwijzing is niet opgeslagen: ${cause instanceof Error ? cause.message : String(cause)}. Voeg hem toe onder Doorverwijzingen.`)
      }
    }

    // Wait until Studio's tree shows the renamed files, then re-render and keep focus on the page.
    const node = findNode(tree, id)!
    const newId = plan.redirects.find(r => r.from === node.route)?.to ?? id
    const settled = () => {
      const files = pageFiles(studio.root())
      return plan.renames.every(r => files.includes(r.newFsPath))
    }
    const start = performance.now()
    while (!settled() && performance.now() - start < 3000) {
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    await refresh()
    busy = false
    element.removeAttribute('aria-busy')
    handleFor(newId)?.focus()
    announce(describe(newId))
  }

  // Click: title opens the page in Studio's editor, handle toggles the move menu.
  list.addEventListener('click', (event) => {
    const target = event.target as Element
    const trigger = target.closest<HTMLElement>('[data-handle], [data-more]')
    if (trigger) {
      if (trigger.dataset.handle && suppressClick) return void (suppressClick = false)
      if (busy) return announce('Bezig…')
      const id = trigger.dataset.handle ?? trigger.dataset.more!
      if (menuFor === id) closeMenu(true)
      else openMenu(id, trigger)
      return
    }
    const open = target.closest<HTMLElement>('[data-open]')
    if (open && !busy) studio.open(open.dataset.open!)
  })

  // Keyboard on a handle.
  list.addEventListener('keydown', (event) => {
    const handle = (event.target as Element).closest<HTMLElement>('[data-handle]')
    const direction = KEYS[event.key]
    if (!handle || !direction) return
    event.preventDefault()
    if (busy) return announce('Bezig…')
    closeMenu(false)
    closePanel(false)
    const target = keyboardTarget(tree, handle.dataset.handle!, direction)
    if (!target) return announce('Die kant kan deze pagina niet op.')
    move(handle.dataset.handle!, target)
  })

  // Pointer drag on a handle.

  const clearDrop = () => {
    indicator.style.display = 'none'
    element.classList.remove('elk-tree--nodrop')
    list.querySelectorAll('.elk-tree__row--target, .elk-tree__row--invalid').forEach(el => el.classList.remove('elk-tree__row--target', 'elk-tree__row--invalid'))
  }

  const endDrag = () => {
    clearDrop()
    list.querySelector('.elk-tree__row--dragging')?.classList.remove('elk-tree__row--dragging')
    element.classList.remove('elk-tree--dragging')
    drag = null
  }

  list.addEventListener('pointerdown', (event) => {
    const handle = (event.target as Element).closest<HTMLElement>('[data-handle]')
    if (!handle || event.button !== 0 || busy) return
    handle.setPointerCapture(event.pointerId)
    drag = { id: handle.dataset.handle!, startY: event.clientY, active: false, valid: false }
  })

  list.addEventListener('pointermove', (event) => {
    if (!drag) return
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.startY) < 4) return
      drag.active = true
      element.classList.add('elk-tree--dragging')
      closeMenu(false)
      closePanel(false)
      list.querySelector(`[data-id="${CSS.escape(drag.id)}"]`)?.classList.add('elk-tree__row--dragging')
    }
    clearDrop()
    const root = element.getRootNode() as ShadowRoot | Document
    const row = root.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('.elk-tree__row')
    if (!row || row.dataset.id === drag.id) {
      drag.over = undefined
      return
    }
    const rect = row.getBoundingClientRect()
    const ratio = (event.clientY - rect.top) / rect.height
    const position: DropPosition = ratio < 0.3 ? 'before' : ratio > 0.7 ? 'after' : 'inside'
    const target = dropTarget(tree, drag.id, row.dataset.id!, position)
    drag.over = { id: row.dataset.id!, position }
    drag.valid = !!target && canMove(tree, drag.id, target, reservedSlugs, treeLayout) === null
    element.classList.toggle('elk-tree--nodrop', !drag.valid)
    if (position === 'inside') {
      row.classList.add(drag.valid ? 'elk-tree__row--target' : 'elk-tree__row--invalid')
    }
    else {
      const listRect = element.getBoundingClientRect()
      const title = row.querySelector<HTMLElement>('.elk-tree__open')!.getBoundingClientRect()
      indicator.style.display = 'block'
      indicator.style.top = `${(position === 'before' ? rect.top : rect.bottom) - listRect.top - 1}px`
      indicator.style.left = `${title.left - listRect.left}px`
      indicator.classList.toggle('elk-tree__indicator--invalid', !drag.valid)
    }
  })

  list.addEventListener('pointerup', () => {
    if (!drag) return
    const { id, active, over, valid } = drag
    endDrag()
    if (!active) return
    suppressClick = true // the click that follows a drag must not open the menu
    setTimeout(() => (suppressClick = false), 0)
    if (!over) return
    const target = dropTarget(tree, id, over.id, over.position)
    if (!valid || !target) {
      // Say why instead of silently doing nothing (the red indicator alone is not enough).
      showError(`Kan hier niet neerzetten: ${(target && canMove(tree, id, target, reservedSlugs, treeLayout)) || 'ongeldige plek.'}`)
      return
    }
    showError('')
    move(id, target)
  })

  list.addEventListener('pointercancel', endDrag)
  element.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drag) endDrag()
  })

  return { element, refresh, sync }
}
