import { nextTick, shallowRef, watch } from 'vue'
import type { Ref } from 'vue'
import { Extension } from '@tiptap/core'
import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { MarkdownDocument } from 'comark'
import { tiptapPosForPath } from '../utils/page-focus'
import { findItemFromFsPath } from '../utils/tree'
import { useEditorTabs } from './useEditorTabs'
import { StudioFeature } from '../types'
import type { PageSelectPayload, TreeItem } from '../types'

// Click-to-edit, app side: a click on a labelled element of the page (hook
// `studio:page:select`, see the module's page-click.ts) opens its file and puts the
// editor on that spot: the caret in the clicked text, the block's property field, or
// the whole block.

export interface PageSelectTarget {
  path: number[]
  /** Prop name, or `slot:<name>` (then `path` is the component's path). */
  field?: string
  /** Characters from the start of the clicked text (prose node or slot wrapper). */
  offset?: number
  /** Text of the clicked prose node or slot wrapper (stale-label guard). */
  text?: string
}

export type PageSelectPlan
  = | { kind: 'text', pos: number }
    | { kind: 'field', pos: number, field: string }
    | { kind: 'block', pos: number }

const COMPONENT_TYPES = new Set(['element', 'u-callout'])

/**
 * The position `offset` text characters after `from`, counting only text nodes between
 * `from` and `to` (block boundaries add no characters, like the DOM text the offset came
 * from). Past the end: the end of the last text. No text at all: the start of the first
 * textblock in the range. Null when the range holds no textblock.
 */
function posAtTextOffset(doc: ProseMirrorNode, from: number, to: number, offset = 0): number | null {
  let remaining = Math.max(0, Math.floor(offset))
  let found: number | null = null
  let lastEnd: number | null = null
  let firstTextblock: number | null = null

  doc.nodesBetween(from, to, (node, pos) => {
    if (found !== null) return false
    if (node.isTextblock && firstTextblock === null) firstTextblock = Math.max(pos + 1, from)
    if (!node.isText) return true
    const start = Math.max(pos, from)
    const end = Math.min(pos + node.nodeSize, to)
    if (remaining <= end - start) {
      found = start + remaining
      return false
    }
    remaining -= end - start
    lastEnd = end
    return false
  })

  if (found !== null) return found
  if (lastEnd !== null) return lastEnd
  if (firstTextblock !== null) return firstTextblock
  return doc.resolve(from).parent.inlineContent ? from : null
}

const squash = (text: string) => text.replace(/\s+/g, '')

/** Start of the top-level block around `pos`. */
function topLevelStart(doc: ProseMirrorNode, pos: number): number {
  const $pos = doc.resolve(pos)
  return $pos.depth === 0 ? pos : $pos.before(1)
}

// Blocks whose own content is the clicked text (comarkToTiptap wraps it in a paragraph).
const TEXT_CONTAINERS = new Set(['listItem', 'tableCell', 'tableHeader'])

/**
 * Where a page click lands in the editor. `tree` is the comark tree of the editor's
 * document (see `tiptapPosForPath`).
 *
 * - Text (no field): the caret at `offset` in the clicked node (paragraph, heading, list
 *   item, table cell, inline run), never past its textblock.
 * - `slot:<name>`: the caret at `offset` in that named slot of the component at `path`.
 * - Any other field (a prop) on an `element` component: that block, whose properties
 *   popover holds the field.
 * - No 1:1 counterpart (`exact: false`), a block without text of its own, a missing slot,
 *   a prop field on anything else (`u-callout` has no props-focus support): the whole block.
 *
 * Stale labels: the page labels follow the stored body, which lags the editor after a
 * structural edit until the page re-renders, so an old path can resolve exactly onto a
 * neighbour. Text targets carry `text` (the clicked node's or slot wrapper's text): when
 * it does not match the editor node (whitespace ignored; an inline run only has to start
 * with it), the plan falls back to the top-level block. Prop-field and whole-component
 * targets carry no fingerprint (a component's DOM text includes prop text in another
 * order): a stale path there can still select the neighbouring block or its properties.
 */
export function planPageSelect(target: PageSelectTarget, doc: ProseMirrorNode, tree: MarkdownDocument): PageSelectPlan {
  const result = tiptapPosForPath(doc, target.path, tree)
  if (!result.exact) return { kind: 'block', pos: result.pos }

  const expected = target.text === undefined ? '' : squash(target.text)
  const stale: PageSelectPlan = { kind: 'block', pos: topLevelStart(doc, result.pos) }

  const $pos = doc.resolve(result.pos)
  if ($pos.parent.inlineContent) {
    // An inline result (mark run or inline node in a textblock): its first character.
    if (expected && !squash(doc.textBetween(result.pos, $pos.end())).startsWith(expected)) return stale
    const pos = posAtTextOffset(doc, result.pos, $pos.end(), target.offset)
    return pos === null ? stale : { kind: 'text', pos }
  }

  const node = doc.nodeAt(result.pos)
  const block: PageSelectPlan = { kind: 'block', pos: result.pos }
  if (!node) return block
  const type = node.type.name

  /** Caret in the text of the node at `pos`, or the fallback when the fingerprint does not match. */
  const textIn = (container: ProseMirrorNode, pos: number): PageSelectPlan => {
    if (expected && squash(container.textContent) !== expected) return stale
    const caret = posAtTextOffset(doc, pos + 1, pos + container.nodeSize - 1, target.offset)
    return caret === null ? block : { kind: 'text', pos: caret }
  }

  if (target.field?.startsWith('slot:')) {
    if (!COMPONENT_TYPES.has(type)) return block
    const name = target.field.slice('slot:'.length)
    let slotPos: number | null = null
    node.forEach((child, offset) => {
      if (slotPos === null && child.type.name === 'slot' && child.attrs.name === name) slotPos = result.pos + 1 + offset
    })
    return slotPos === null ? block : textIn(doc.nodeAt(slotPos)!, slotPos)
  }

  if (target.field) return type === 'element' ? { kind: 'field', pos: result.pos, field: target.field } : block

  if ((node.isTextblock && type !== 'codeBlock') || TEXT_CONTAINERS.has(type)) return textIn(node, result.pos)
  return block
}

/** Asks the component view at `pos` to open its properties and focus the field of prop `field`. */
export const propsFocusRequest: Ref<{ pos: number, field: string } | null> = shallowRef(null)

/**
 * `tree`: the comark tree of the editor's current document (rebuilt from the editor after
 * every edit). `isBusy`: that rebuild is running (the tree lags the editor).
 */
interface BoundEditor { editor: Editor, fsPath: string, tree: () => MarkdownDocument | undefined, isBusy: () => boolean }

/** The page editor showing file `fsPath` (null while loading or switching files). */
const boundEditor = shallowRef<BoundEditor | null>(null)

/**
 * Binds the page editor for page selections. ContentEditorTipTap adds `extension` and
 * calls `sync` once the editor shows the document of a file (after UEditor applied it).
 */
export function createPageSelectBinding() {
  let editor: Editor | null = null
  let synced: Omit<BoundEditor, 'editor'> | null = null

  const publish = () => {
    boundEditor.value = editor && synced ? { editor, ...synced } : null
  }

  const extension = Extension.create({
    name: 'elkedaiPageSelect',
    onCreate() {
      editor = this.editor
      publish()
    },
    onDestroy() {
      if (boundEditor.value?.editor === editor) boundEditor.value = null
      editor = null
    },
  })

  return {
    extension,
    sync(fsPath: string, tree: () => MarkdownDocument | undefined, isBusy: () => boolean = () => false) {
      synced = { fsPath, tree, isBusy }
      publish()
    },
    dispose() {
      if (boundEditor.value && boundEditor.value.editor === editor) boundEditor.value = null
      synced = null
    },
  }
}

const EDITOR_TIMEOUT = 5000

function waitForEditor(fsPath: string): Promise<BoundEditor | null> {
  const ready = () => {
    const bound = boundEditor.value
    // (onDestroy and file switches unbind: a bound editor is alive and shows `fsPath`.)
    return bound && bound.fsPath === fsPath ? bound : null
  }
  if (ready()) return Promise.resolve(ready())

  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      stop()
      resolve(null)
    }, EDITOR_TIMEOUT)
    const stop = watch(boundEditor, () => {
      const bound = ready()
      if (!bound) return
      clearTimeout(timer)
      stop()
      resolve(bound)
    })
  })
}

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve))

async function applyPlan(editor: Editor, plan: PageSelectPlan) {
  if (plan.kind === 'text') {
    editor.chain().setTextSelection(plan.pos).scrollIntoView().focus().run()
    return
  }
  if (plan.kind !== 'field') {
    editor.chain().setNodeSelection(plan.pos).scrollIntoView().focus().run()
    return
  }
  // No editor focus here: TipTap's focus() runs a frame later (the view has no focus right after a click on
  // the page) and would take focus back from the props field. Closing the popover returns focus to its
  // trigger inside the block, i.e. to the editor.
  editor.chain().setNodeSelection(plan.pos).scrollIntoView().run()

  const request = { pos: plan.pos, field: plan.field }
  propsFocusRequest.value = request
  // The component view takes it in its watcher; nobody did by the next tick: drop it.
  await nextTick()
  if (propsFocusRequest.value === request) propsFocusRequest.value = null
}

export interface PageSelectDeps {
  context: { currentFeature: { value: StudioFeature | null }, switchFeature: (feature: StudioFeature) => Promise<unknown> }
  documentTree: {
    root: { value: TreeItem[] }
    selectItemByFsPath: (fsPath: string, options?: { navigate?: boolean }) => Promise<unknown>
  }
  ui: { open: () => void }
}

/** Only the latest click applies its plan (an earlier one may still be opening its file). */
let latestRequest = 0

/**
 * "Bewerken": open the clicked file in the editor (without navigating: the page is already
 * on screen) and put the editor on the clicked spot. Task 6's link menu calls this too.
 */
export async function editPageTarget(payload: PageSelectPayload, { context, documentTree, ui }: PageSelectDeps) {
  const request = ++latestRequest
  const current = () => request === latestRequest

  if (!findItemFromFsPath(documentTree.root.value, payload.fsPath)) {
    console.warn('[nuxt-studio] click-to-edit: file not in the content tree', payload.fsPath)
    return
  }

  if (context.currentFeature.value !== StudioFeature.Content) {
    await context.switchFeature(StudioFeature.Content)
    if (!current()) return
  }
  await documentTree.selectItemByFsPath(payload.fsPath, { navigate: false })
  if (!current()) return
  ui.open()

  const bound = await waitForEditor(payload.fsPath)
  if (!current()) return
  if (!bound) {
    console.warn('[nuxt-studio] click-to-edit: no editor for', payload.fsPath)
    return
  }
  // The editor is hidden (v-show) while another tab is active: show the text tab first. No-op without tabs.
  useEditorTabs().activateBody()
  // Let the editor view render (it may have just mounted) before scrolling to the spot.
  await nextTick()
  await nextFrame()
  const tree = bound.tree()
  // Still the same editor on the same file (not destroyed, not switched meanwhile).
  if (!current() || boundEditor.value !== bound || !tree) return

  const { doc } = bound.editor.state
  let plan = planPageSelect(payload, doc, tree)
  // The tree is being rebuilt from the editor: paths cannot be trusted beyond the top-level block.
  if (bound.isBusy()) plan = { kind: 'block', pos: topLevelStart(doc, plan.pos) }
  await applyPlan(bound.editor, plan)
}

/** The link click the "Bewerken / Naar pagina" menu (ShellPageLinkMenu) is open for; null: closed. */
export const linkMenuTarget = shallowRef<PageSelectPayload | null>(null)

/**
 * Handler of the `studio:page:select` hook. A link click opens the link menu ("Bewerken" /
 * "Naar pagina") at the link; any other click closes it and goes straight to the editor.
 */
export async function onPageSelect(payload: PageSelectPayload, deps: PageSelectDeps) {
  if (payload.link) {
    // The menu is the latest click: an edit still opening its file stops here.
    latestRequest++
    linkMenuTarget.value = payload
    return
  }
  linkMenuTarget.value = null
  await editPageTarget(payload, deps)
}

/** Menu item indexes: 0 "Bewerken", 1 "Naar pagina". */
export const LINK_MENU_ITEMS = 2

/**
 * Keyboard of the link menu (role="menu"), item `index` focused: ArrowDown/ArrowUp move
 * (wrapping), Home/End go to the first/last item, Enter/Space choose, Escape/Tab close.
 * Null: not a menu key (leave the event alone).
 */
export function linkMenuKeys(key: string, index: number): { index: number } | { choose: number } | { close: true } | null {
  switch (key) {
    case 'ArrowDown': return { index: (index + 1) % LINK_MENU_ITEMS }
    case 'ArrowUp': return { index: (index - 1 + LINK_MENU_ITEMS) % LINK_MENU_ITEMS }
    case 'Home': return { index: 0 }
    case 'End': return { index: LINK_MENU_ITEMS - 1 }
    case 'Enter':
    case ' ': return { choose: index }
    case 'Escape':
    case 'Tab': return { close: true }
    default: return null
  }
}

export type LinkDestination = { kind: 'route', path: string } | { kind: 'external', url: string }

/** A path ending in a known file extension (`/brochure.pdf`): a file, not a page of the site router. Dotted routes (`/v2.0`) stay pages. */
const FILE_PATH = /\.(?:pdf|docx|xlsx|pptx|zip|jpg|jpeg|png|gif|webp|svg|mp4|mp3|csv|txt)$/i

/** Schemes "Naar pagina" may follow. Anything else (`javascript:`, `data:`, `vbscript:`, `blob:`, `file:`) would run or open from the signed-in Studio origin. */
const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:'])

/**
 * Where "Naar pagina" goes for `href`, resolved against the current page `base`: a page of
 * this site (same origin, http(s), no file extension) through the site router; anything
 * else (other origin, mailto:/tel:, a file) as the link itself. Null: unparsable or not an
 * allowed scheme (only http(s), mailto and tel).
 */
export function linkDestination(href: string, base: string): LinkDestination | null {
  let url: URL
  try {
    url = new URL(href, base)
  }
  catch {
    return null
  }
  // (URL parsing strips leading whitespace and lower-cases the scheme: ` JAVASCRIPT:` → `javascript:`.)
  if (!SAFE_PROTOCOLS.has(url.protocol)) return null
  const internal = (url.protocol === 'http:' || url.protocol === 'https:')
    && url.origin === new URL(base).origin
    && !FILE_PATH.test(url.pathname)
  return internal ? { kind: 'route', path: url.pathname + url.search + url.hash } : { kind: 'external', url: url.href }
}

export interface LinkActionDeps {
  /** "Bewerken": the edit path (`editPageTarget`). */
  edit: (payload: PageSelectPayload) => Promise<unknown>
  /** The site router (`host.app.navigateTo`); the editor follows the route as usual. */
  navigateTo: (path: string) => void
  open: (url: string, target: string, features: string) => unknown
  /** Fallback for resolving relative links when the payload has no `base` (the link's document URL). */
  base: string
}

/** Runs menu item `choice` (0 "Bewerken", 1 "Naar pagina") for the link click `payload`. */
export async function chooseLinkAction(choice: number, payload: PageSelectPayload, { edit, navigateTo, open, base }: LinkActionDeps) {
  if (choice === 0) {
    await edit(payload)
    return
  }
  const destination = payload.link ? linkDestination(payload.link, payload.base ?? base) : null
  if (!destination) {
    console.warn('[nuxt-studio] click-to-edit: cannot follow link', payload.link)
    return
  }
  if (destination.kind === 'route') navigateTo(destination.path)
  else open(destination.url, '_blank', 'noopener,noreferrer')
}

const MENU_GAP = 4
const VIEWPORT_MARGIN = 8

/**
 * Fixed position of the link menu (`size`) for the link at `rect` (viewport coordinates):
 * below the link, left-aligned; above it when there is no room below; kept inside the viewport.
 */
export function placeLinkMenu(
  rect: PageSelectPayload['rect'],
  size: { width: number, height: number },
  viewport: { width: number, height: number },
): { left: number, top: number } {
  const clamp = (value: number, max: number) => Math.max(VIEWPORT_MARGIN, Math.min(value, max))
  const below = rect.y + rect.height + MENU_GAP
  const above = rect.y - MENU_GAP - size.height
  const top = below + size.height <= viewport.height - VIEWPORT_MARGIN || above < VIEWPORT_MARGIN ? below : above
  return {
    left: clamp(rect.x, viewport.width - VIEWPORT_MARGIN - size.width),
    top: clamp(top, viewport.height - VIEWPORT_MARGIN - size.height),
  }
}
