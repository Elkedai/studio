/**
 * Click-to-edit labels.
 *
 * During a Studio session the site stamps every body element with its path in the
 * stored document (`data-studio-node`), the renderer root with its file
 * (`data-studio-file`) and component fields with their prop name (`data-studio-field`).
 * Studio maps that path back to the TipTap document (`tiptapPosForPath` in the app).
 */

import { HTML_BLOCK_TAGS, HTML_INLINE_TAGS } from './document/html-tags'

export const STUDIO_NODE_ATTR = 'data-studio-node'
export const STUDIO_FILE_ATTR = 'data-studio-file'
export const STUDIO_FIELD_ATTR = 'data-studio-field'

type MinimarkNode = string | [string | null, Record<string, unknown> | undefined, ...MinimarkNode[]]

const isElement = (node: MinimarkNode): node is Exclude<MinimarkNode, string> => Array.isArray(node) && typeof node[0] === 'string'
const isBlock = (node: MinimarkNode) => isElement(node) && HTML_BLOCK_TAGS.has(node[0] as string)
const isInline = (node: MinimarkNode) => typeof node === 'string' || (isElement(node) && HTML_INLINE_TAGS.has(node[0] as string))
const isHardBreak = (node: MinimarkNode | undefined) => node !== undefined && isElement(node) && node[0] === 'br'

/**
 * Whether the legacy bridge (`mdcToComark` in document/legacy.ts) renumbers these
 * children, so a stored index would point at another node in the editor:
 * - `normalizeMdcChildren`: inline and block children mixed → inline runs wrapped in a
 *   `p` (whitespace-only runs dropped), at the root and in every element;
 * - `dropNewlineAfterHardBreaks`: a `"\n"` text right after a `br` is dropped.
 */
function isRenumberedByBridge(children: MinimarkNode[]): boolean {
  if (children.some(isBlock) && children.some(isInline)) return true
  return children.some((child, index) => child === '\n' && isHardBreak(children[index - 1]))
}

const isCloseMarkersOnly = (text: string) => text.trim() !== '' && text.split('\n').every(line => /^:{2,}$/.test(line.trim()) || !line.trim())
const TRAILING_CLOSE_MARKERS = /(?:\n[ \t]*:{2,}[ \t]*)+$/

/**
 * A `p` holding @nuxtjs/mdc's missed `::` close markers inside a component: the bridge
 * (`repairMdcRoot`) then moves the captured siblings up, possibly to the root.
 */
function hasCloseMarkerArtifact(node: MinimarkNode, inContainer = false): boolean {
  if (!isElement(node)) return false
  const [tag, , ...children] = node as [string, unknown, ...MinimarkNode[]]
  if (inContainer && tag === 'p') {
    const last = children.at(-1)
    if (children.length === 1 && typeof last === 'string' && isCloseMarkersOnly(last)) return true
    if (typeof last === 'string' && TRAILING_CLOSE_MARKERS.test(last)) return true
  }
  const container = tag === 'template' || (!HTML_BLOCK_TAGS.has(tag) && !HTML_INLINE_TAGS.has(tag))
  return children.some(child => hasCloseMarkerArtifact(child, container))
}

/** `path` undefined: an ancestor level is renumbered by the bridge, label nothing below it. */
function labelNode(node: MinimarkNode, path: string | undefined): MinimarkNode {
  if (!isElement(node)) return node
  const [tag, props, ...children] = node
  const childrenKeepIndexes = path !== undefined && !isRenumberedByBridge(children)
  return [
    tag,
    path === undefined ? props : { ...(props || {}), [STUDIO_NODE_ATTR]: path },
    ...children.map((child, index) => labelNode(child, childrenKeepIndexes ? `${path}.${index}` : undefined)),
  ]
}

/**
 * Returns a copy of a stored minimark body (`{ type: 'minimark', value: [...] }`, as
 * `@nuxt/content` stores it and `ContentRenderer` receives it) where every element
 * `[tag, props, ...children]` carries `props[STUDIO_NODE_ATTR] = path`.
 *
 * Path = dot-separated indexes into the children arrays as stored: the first index
 * is the position in `body.value`, every next one the position among the element's
 * children (text nodes included, tag and props excluded). `"1.0.2"` is
 * `value[1]` → its first child → that child's third child.
 *
 * Levels whose child indexes the legacy bridge changes (see `isRenumberedByBridge`) and
 * everything below them stay unlabelled, so a click there resolves to the nearest
 * labelled ancestor (a whole block) instead of a wrong node. A body with a missed MDC
 * close marker (`hasCloseMarkerArtifact`) is not labelled at all.
 *
 * Anything that is not a minimark body is returned untouched. Never mutates.
 */
export function labelMinimarkBody<B>(body: B): B {
  const { type, value } = (body ?? {}) as { type?: unknown, value?: unknown }
  if (!body || typeof body !== 'object' || type !== 'minimark' || !Array.isArray(value)) return body
  const nodes = value as MinimarkNode[]
  // Repairs can move nodes across levels, up to the root: no path can be trusted.
  if (nodes.some(node => hasCloseMarkerArtifact(node))) return body
  const rootKeepsIndexes = !isRenumberedByBridge(nodes)
  return {
    ...body,
    value: nodes.map((node, index) => labelNode(node, rootKeepsIndexes ? String(index) : undefined)),
  }
}

const PATH_PATTERN = /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*))*$/

/** `"1.0.2"` → `[1, 0, 2]`; anything else (empty, negative, non-numeric) → `null`. */
export function parseNodePath(path: string): number[] | null {
  if (typeof path !== 'string' || !PATH_PATTERN.test(path)) return null
  return path.split('.').map(Number)
}
