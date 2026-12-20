/**
 * Click-to-edit, host side: which stored node a click on the page belongs to.
 *
 * The site labels elements during a Studio session (see studio-labels.ts):
 * `data-studio-file` on the renderer root, `data-studio-node` (path in the stored body)
 * on body elements, `data-studio-field` (prop name or `slot:<name>`) on component fields.
 */

import type { ComponentMeta } from 'nuxt-studio/app'
import { kebabCase, pascalCase } from 'scule'
import { STUDIO_FIELD_ATTR, STUDIO_FILE_ATTR, STUDIO_NODE_ATTR, parseNodePath } from './studio-labels'
import { HTML_BLOCK_TAGS, HTML_INLINE_TAGS } from './document/html-tags'

export interface PageElement {
  tagName: string
  getAttribute(name: string): string | null
  parentElement: PageElement | null
}

export interface PageTarget {
  /** Content id of the renderer (`pages/index.md`), not yet a file path. */
  fileId: string
  path: number[]
  field?: string
  link?: string
}

/** Payload of the `studio:page:select` hook. */
export interface PageSelectPayload {
  fsPath: string
  path: number[]
  field?: string
  offset?: number
  /** Fingerprint of the clicked text (see `textFingerprint`): prose node or slot wrapper; absent for prop fields. */
  text?: string
  link?: string
  /** Base URL of the document the link is in (`baseURI`), to resolve a relative `link`. */
  base?: string
  rect: { x: number, y: number, width: number, height: number }
}

/**
 * Trimmed text of the element that supplied a text target (prose node, slot wrapper).
 * The app compares it with the editor's node to catch labels that lag behind the editor.
 */
export function textFingerprint(element: { textContent: string | null } | undefined): string | undefined {
  const text = element?.textContent?.trim()
  return text ? text : undefined
}

/** Native controls stay operable: a click on (or inside) one is never taken. */
const EXEMPT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT', 'OPTION', 'LABEL', 'VIDEO', 'AUDIO', 'SUMMARY'])

const isEditable = (element: PageElement) => {
  const value = element.getAttribute('contenteditable')
  return value !== null && value.toLowerCase() !== 'false'
}

const HEADING_TAGS = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6'])

/**
 * The anchor a prose heading wraps around its own text (`<h2 id="x"><a href="#x">`): a click on it is a
 * click on the heading text, not on a link (no menu).
 */
function isHeadingSelfAnchor(element: PageElement): boolean {
  const heading = element.parentElement
  if (!heading || !HEADING_TAGS.has(heading.tagName.toUpperCase())) return false
  const id = heading.getAttribute('id')
  return Boolean(id) && element.getAttribute('href') === `#${id}`
}

/** A resolved target plus the elements that supplied its path, field and link. */
export interface PageElements<E extends PageElement = PageElement> {
  target: PageTarget
  node: E
  field?: E
  link?: E
}

/**
 * Walks up from the clicked element to the renderer root.
 * - `path`: nearest parsable `data-studio-node` at or above the click (unparsable labels are skipped;
 *   unlabelled levels resolve to the nearest labelled ancestor, a path is never invented).
 * - `field`: nearest `data-studio-field` at or above the click that is inside (or on) that node's element.
 * - `link`: `href` of the nearest `a[href]` at or above the click.
 * Returns null outside a renderer (header, footer, Studio UI), above every node, for form
 * fields and labels, buttons and links inside a form, video/audio, `summary` and editable regions.
 */
export function resolvePageElements<E extends PageElement>(start: E): PageElements<E> | null {
  let path: number[] | null = null
  let node: E | undefined
  let fieldElement: E | undefined
  let linkElement: E | undefined
  let inButton = false

  for (let element: E | null = start; element; element = element.parentElement as E | null) {
    const tag = element.tagName.toUpperCase()
    if (EXEMPT_TAGS.has(tag) || isEditable(element)) return null
    if (tag === 'BUTTON') inButton = true
    // Buttons and links inside a form (submit, error-summary links) keep working; plain text selects the form block.
    if (tag === 'FORM' && (inButton || linkElement)) return null

    if (!linkElement && tag === 'A' && element.getAttribute('href') && !isHeadingSelfAnchor(element)) linkElement = element
    if (!path) {
      if (!fieldElement && element.getAttribute(STUDIO_FIELD_ATTR)) fieldElement = element
      const label = element.getAttribute(STUDIO_NODE_ATTR)
      if (label !== null) {
        path = parseNodePath(label)
        if (path) node = element
      }
    }

    const fileId = element.getAttribute(STUDIO_FILE_ATTR)
    if (fileId) {
      if (!path || !node) return null
      const field = fieldElement?.getAttribute(STUDIO_FIELD_ATTR) ?? undefined
      const link = linkElement?.getAttribute('href') ?? undefined
      return {
        target: { fileId, path, ...(field ? { field } : {}), ...(link ? { link } : {}) },
        node,
        ...(fieldElement ? { field: fieldElement } : {}),
        ...(linkElement ? { link: linkElement } : {}),
      }
    }
  }
  return null
}

export function resolvePageTarget(start: PageElement): PageTarget | null {
  return resolvePageElements(start)?.target ?? null
}

type StoredNode = string | [string | null, Record<string, unknown> | undefined, ...StoredNode[]]
const isStoredElement = (node: StoredNode | undefined): node is Exclude<StoredNode, string> => Array.isArray(node) && typeof node[0] === 'string'
const isComponentTag = (tag: string) => !HTML_BLOCK_TAGS.has(tag) && !HTML_INLINE_TAGS.has(tag)

/** Dutch names for the prose elements an editor recognises. */
const TAG_NAMES: Record<string, string> = {
  h1: 'Kop', h2: 'Kop', h3: 'Kop', h4: 'Kop', h5: 'Kop', h6: 'Kop',
  p: 'Alinea', li: 'Lijstitem', ul: 'Lijst', ol: 'Lijst', a: 'Link', img: 'Afbeelding',
  blockquote: 'Citaat', pre: 'Code', code: 'Code', table: 'Tabel', strong: 'Vet', em: 'Cursief',
  section: 'Sectie', div: 'Blok', article: 'Blok', figure: 'Afbeelding', picture: 'Afbeelding', span: 'Tekst',
}
const readableTag = (tag: string) => TAG_NAMES[tag.toLowerCase()] ?? pascalCase(tag.toLowerCase())

function fieldLabel(field: string, component: ComponentMeta | undefined): string {
  const studio = component?.meta.studio
  if (field.startsWith('slot:')) {
    const slot = field.slice(5)
    return studio?.slots?.[slot]?.label ?? slot
  }
  const prop = (studio?.props as Record<string, { label?: string }> | undefined)?.[field]
  return prop?.label ?? field
}

/**
 * Hover label "Blok · veld" for a resolved target, from the stored (minimark) body:
 * block = nearest component at or above the path, named by its meta `label` (else its
 * name), numbered when its parent holds more than one of the same component ("Kaart 2");
 * part = the field's prop/slot label, or the prose element's name when the target is
 * below the component. Without a body (or a path that no longer fits) → readable tag name.
 */
export function describePageTarget(
  body: unknown,
  path: number[],
  field: string | undefined,
  components: ComponentMeta[],
  fallbackTag: string,
): string {
  const value = (body as { type?: unknown, value?: unknown } | undefined)?.type === 'minimark'
    ? (body as { value: StoredNode[] }).value
    : undefined

  // Chain of [siblings, index] from the root to the target.
  const chain: { siblings: StoredNode[], index: number }[] = []
  let siblings = value
  for (const index of path) {
    const node = siblings?.[index]
    if (!siblings || !isStoredElement(node)) {
      chain.length = 0
      break
    }
    chain.push({ siblings, index })
    siblings = node.slice(2) as StoredNode[]
  }

  // Fallback: only the element's name, never a technical field name.
  if (!chain.length) return readableTag(fallbackTag)

  const nodeAt = (step: { siblings: StoredNode[], index: number }) => step.siblings[step.index] as Exclude<StoredNode, string>
  const target = nodeAt(chain.at(-1)!)
  const blockStep = [...chain].reverse().find(step => isComponentTag(nodeAt(step)[0] as string))

  if (!blockStep) {
    return [readableTag(target[0] as string), field ? fieldLabel(field, undefined) : undefined].filter(Boolean).join(' · ')
  }

  const tag = nodeAt(blockStep)[0] as string
  const component = components.find(c => c.name === kebabCase(tag))
  let block = component?.meta.studio?.label ?? pascalCase(tag)
  const same = blockStep.siblings.filter(node => isStoredElement(node) && node[0] === tag)
  if (same.length > 1) block += ` ${same.indexOf(nodeAt(blockStep)) + 1}`

  const part = field
    ? fieldLabel(field, component)
    : (target !== nodeAt(blockStep) ? readableTag(target[0] as string) : undefined)
  return [block, part].filter(Boolean).join(' · ')
}

/**
 * Text offset of the point (x, y) within `container`, in characters of its text content,
 * or undefined when the browser finds no caret there or it lies outside the container.
 */
export function caretOffsetIn(container: Element, x: number, y: number): number | undefined {
  const doc = container.ownerDocument as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node, offset: number } | null
  }
  let node: Node | undefined
  let offset = 0
  const position = doc.caretPositionFromPoint?.(x, y)
  if (position) {
    node = position.offsetNode
    offset = position.offset
  }
  else {
    const range = doc.caretRangeFromPoint?.(x, y)
    if (range) {
      node = range.startContainer
      offset = range.startOffset
    }
  }
  if (!node || !container.contains(node)) return undefined
  const range = doc.createRange()
  range.selectNodeContents(container)
  try {
    range.setEnd(node, offset)
  }
  catch {
    return undefined
  }
  return range.toString().length
}

/**
 * Rect of `element` in viewport coordinates of the top window: inside the device preview's
 * iframe the frame's position and its scale (the preview may be scaled down to fit) are added.
 */
export function rectInTopWindow(element: Element, top: Window = window): PageSelectPayload['rect'] {
  const rect = element.getBoundingClientRect()
  const view = element.ownerDocument.defaultView
  const frame = view?.frameElement
  if (!view || !frame || view === top) {
    return { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
  }
  const frameRect = frame.getBoundingClientRect()
  const scale = view.innerWidth ? frameRect.width / view.innerWidth : 1
  return {
    x: frameRect.left + rect.left * scale,
    y: frameRect.top + rect.top * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  }
}

/** The element whose box a target is about: the link, else the field wrapper, else the node. */
export function targetElement<E extends PageElement>(found: PageElements<E>): E {
  return found.link ?? found.field ?? found.node
}

const channel = (value: number) => {
  const c = value / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function parseColor(color: string): [number, number, number] | null {
  const hex = color.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1]
  if (hex) {
    const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex
    return [0, 2, 4].map(i => Number.parseInt(full.slice(i, i + 2), 16)) as [number, number, number]
  }
  const rgb = color.trim().match(/^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/i)
  return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])] : null
}

/**
 * Label text colour on a solid `background` (hex or rgb()): black or white, whichever has
 * the higher contrast (WCAG relative luminance; one of them always reaches 4.5:1).
 * Unparsable → white (the default highlight is dark).
 */
export function readableTextOn(background: string): '#000000' | '#ffffff' {
  const rgb = parseColor(background)
  if (!rgb) return '#ffffff'
  const luminance = 0.2126 * channel(rgb[0]) + 0.7152 * channel(rgb[1]) + 0.0722 * channel(rgb[2])
  const onWhite = 1.05 / (luminance + 0.05)
  const onBlack = (luminance + 0.05) / 0.05
  return onBlack >= onWhite ? '#000000' : '#ffffff'
}
