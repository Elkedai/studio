import type { Mark, Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { ElementNode, MarkdownDocument, Node as MarkdownNode } from 'comark'
import { getAttrs, getChildren, getTag, isComment, isElement } from './comark'

export interface PagePos {
  /** Block: the position right before the node. Inline: the position of its first character. */
  pos: number
  /** `false`: no 1:1 counterpart in the editor; `pos` is the start of the nearest top-level block. */
  exact: boolean
}

interface Positioned { node: ProseMirrorNode, pos: number }

/** One stored inline child as it lands in a textblock: a run of inline nodes. */
interface InlineSegment {
  pos: number
  nodes: Positioned[]
  /** Marks added by the stored ancestors; the stored children of this segment add the rest. */
  marks: readonly Mark[]
  /** The segment is a single inline node (`inline-element`, `span-style`, `binding`, …), not a mark run. */
  isNode: boolean
}

/** `source`: the comark element the block was built from (unknown below inline content and table rows). */
type Target = { kind: 'block', node: ProseMirrorNode, pos: number, source?: ElementNode } | { kind: 'inline', segment: InlineSegment } | { kind: 'rows', rows: Positioned[] }

const COMPONENT_TYPES = new Set(['element', 'u-callout'])

// Tags comarkToTiptap turns into marks: an inline-first template is wrapped in one paragraph.
const MARK_TAGS = new Set(['strong', 'em', 'del', 'code', 'a'])

const asElement = (node: MarkdownNode | undefined): ElementNode | undefined => node !== undefined && isElement(node) ? node : undefined
const isInlineSource = (node: MarkdownNode | undefined) => typeof node === 'string' || (node !== undefined && isElement(node) && MARK_TAGS.has(getTag(node)))
const isTemplate = (node: MarkdownNode) => isElement(node) && getTag(node) === 'template'
const isDefaultTemplate = (node: MarkdownNode) => {
  const attrs = getAttrs(node as ElementNode)
  return attrs.name === 'default' || attrs['v-slot:default'] !== undefined
}

const hasMark = (marks: readonly Mark[], mark: Mark) => marks.some(m => m.eq(mark))

function childrenOf(node: ProseMirrorNode, pos: number): Positioned[] {
  const out: Positioned[] = []
  node.forEach((child, offset) => out.push({ node: child, pos: pos + 1 + offset }))
  return out
}

/**
 * Split inline nodes back into the stored children they came from. A mark element
 * (`strong`, `em`, `a`, `del`, `code`) adds one mark to every node it produced; a text
 * child adds none; any other inline element is a single node.
 */
function inlineSegments(nodes: Positioned[], context: readonly Mark[]): InlineSegment[] {
  const segments: InlineSegment[] = []
  let index = 0
  while (index < nodes.length) {
    const first = nodes[index]!
    const added = first.node.marks.filter(mark => !hasMark(context, mark))

    if (!added.length) {
      segments.push({ pos: first.pos, nodes: [first], marks: context, isNode: !first.node.isText })
      index++
      continue
    }

    // The outermost stored mark element spans the longest run of nodes carrying it.
    let best = { mark: added[0]!, length: 0 }
    for (const mark of added) {
      let length = 0
      while (index + length < nodes.length && hasMark(nodes[index + length]!.node.marks, mark)) length++
      if (length > best.length) best = { mark, length }
    }
    segments.push({ pos: first.pos, nodes: nodes.slice(index, index + best.length), marks: [...context, best.mark], isNode: false })
    index += best.length
  }
  return segments
}

function textblockSegments(node: ProseMirrorNode, pos: number): InlineSegment[] {
  return inlineSegments(childrenOf(node, pos), [])
}

function blockChild(node: ProseMirrorNode, pos: number, index: number, source?: MarkdownNode): Target | null {
  if (index >= node.childCount) return null
  const child = childrenOf(node, pos)[index]!
  return { kind: 'block', node: child.node, pos: child.pos, source: asElement(source) }
}

/** The inline children of a single wrapping paragraph (first child of `node`). */
function wrappedInline(node: ProseMirrorNode, pos: number, index: number): Target | null {
  const paragraph = node.firstChild
  return paragraph?.isTextblock ? inlineChild(textblockSegments(paragraph, pos + 1), index) : null
}

/**
 * Stored children of a component, replaying comarkToTiptap on the source element:
 * `wrapChildrenWithinSlot` (non-templates into a leading default slot, unless the
 * element has its own default template) and `createTemplateNode` (inline-first
 * children wrapped into one paragraph).
 */
function componentChildFromSource(node: ProseMirrorNode, pos: number, index: number, source: ElementNode): Target | null {
  const children = getChildren(source)
  const child = children[index]
  if (child === undefined) return null
  const slots = childrenOf(node, pos)

  if (typeof children[0] === 'string') {
    // __tiptapWrap: every child is inline content of the default slot's paragraph.
    return slots[0] ? wrappedInline(slots[0].node, slots[0].pos, index) : null
  }

  const templates = children.filter(isTemplate)
  const others = children.filter(c => !isTemplate(c))
  const hasOwnDefault = templates.some(isDefaultTemplate)
  // Non-templates merged into an authored default template: rare, not replayed.
  if (others.length && hasOwnDefault) return null

  const leadingDefault = others.length > 0 ? 1 : 0
  if (isTemplate(child)) {
    const slot = slots[leadingDefault + templates.indexOf(child)]
    return slot ? { kind: 'block', node: slot.node, pos: slot.pos, source: child as ElementNode } : null
  }

  const slot = slots[0]
  if (!slot || slot.node.attrs.name !== 'default') return null
  const at = others.indexOf(child)
  return isInlineSource(others[0]) ? wrappedInline(slot.node, slot.pos, at) : blockChild(slot.node, slot.pos, at, child)
}

function slotChildFromSource(node: ProseMirrorNode, pos: number, index: number, source: ElementNode): Target | null {
  const children = getChildren(source)
  if (index >= children.length) return null
  return isInlineSource(children[0]) ? wrappedInline(node, pos, index) : blockChild(node, pos, index, children[index])
}

function inlineChild(segments: InlineSegment[], index: number): Target | null {
  const segment = segments[index]
  return segment ? { kind: 'inline', segment } : null
}

/** `table > thead|tbody > tr`: the bridge drops the sections, header rows are the leading rows of header cells. */
function tableSection(node: ProseMirrorNode, pos: number, index: number): Target | null {
  const rows = childrenOf(node, pos)
  const isHeaderRow = (row: Positioned) => row.node.childCount > 0 && row.node.firstChild!.type.name === 'tableHeader'
  let headerCount = 0
  while (headerCount < rows.length && isHeaderRow(rows[headerCount]!)) headerCount++
  const sections = headerCount ? [rows.slice(0, headerCount), rows.slice(headerCount)] : [rows]
  const section = sections[index]
  return section?.length ? { kind: 'rows', rows: section } : null
}

function storedChild(target: Target, index: number): Target | null {
  if (target.kind === 'rows') {
    const row = target.rows[index]
    return row ? { kind: 'block', node: row.node, pos: row.pos } : null
  }

  if (target.kind === 'inline') {
    const { segment } = target
    if (!segment.isNode) return inlineChild(inlineSegments(segment.nodes, segment.marks), index)
    const [{ node, pos }] = segment.nodes as [Positioned]
    // A block the bridge left inside a paragraph (nested list in a list item).
    if (!node.isInline) return storedChild({ kind: 'block', node, pos }, index)
    return node.inlineContent ? inlineChild(inlineSegments(childrenOf(node, pos), node.marks), index) : null
  }

  const { node, pos, source } = target
  const type = node.type.name
  // Components and slots are only replayed from their comark source (lost inside inline content or tables: not exact).
  if (COMPONENT_TYPES.has(type)) return source ? componentChildFromSource(node, pos, index, source) : null
  if (type === 'slot') return source ? slotChildFromSource(node, pos, index, source) : null
  // comarkToTiptap always wraps a list item's children in one paragraph.
  if (type === 'listItem') return wrappedInline(node, pos, index)
  // Cells hold inline content (comarkToTiptap wraps it in one paragraph).
  if (type === 'tableCell' || type === 'tableHeader') {
    return node.childCount === 1 && node.firstChild!.isTextblock ? wrappedInline(node, pos, index) : blockChild(node, pos, index)
  }
  if (type === 'table') return tableSection(node, pos, index)
  if (node.isTextblock && type !== 'codeBlock') return inlineChild(textblockSegments(node, pos), index)
  if (type === 'bulletList' || type === 'orderedList' || type === 'blockquote' || type === 'tableRow') {
    return blockChild(node, pos, index, source ? getChildren(source)[index] : undefined)
  }
  // codeBlock (`pre > code`), leaves, unknown nodes: no stored children survive.
  return null
}

/**
 * Translate a stored-body path (see `labelMinimarkBody`) into a position in the
 * TipTap document of the same file.
 *
 * The site renders the body as stored (minimark); the editor shows that body after the
 * legacy bridge (`mdcToComark`, 1:1 on element indexes) and `comarkToTiptap`. `tree` is
 * the comark tree the editor was built from (`document.body` in ContentEditorTipTap):
 * the walk replays comarkToTiptap on it, because the TipTap nodes alone cannot tell
 * dropped or reordered stored children apart. The rules between a stored child index
 * and a TipTap child:
 *
 * - Top level: doc child 0 is `frontmatter`; then one block per kept tree node. Top-level
 *   text, comments and `style` elements (dropped by comarkToTiptap) are skipped; a path
 *   onto one of them is not exact.
 * - Component (`element`/`u-callout`): text-first children (`__tiptapWrap`) are the
 *   inline content of the default slot's paragraph. Otherwise non-template children go
 *   into a leading `default` slot (inline-first ones as the inline content of its
 *   paragraph), templates follow as slots in stored order. Non-templates next to an
 *   authored `#default` template: not exact.
 * - Slot (`template`): inline-first children are the inline content of its single
 *   paragraph, otherwise block child `i`.
 * - List item: always inline child `i` of its paragraph (comarkToTiptap wraps all).
 * - Table: `thead`/`tbody` have no node (rows are flattened); their rows map to the
 *   leading header rows / the remaining rows. Cells: inline child `i` of their single
 *   paragraph.
 * - Paragraph/heading: inline children. A text child is a run without new marks, a
 *   mark element (`a`, `strong`, `em`, `del`, `code`) the longest run carrying its
 *   mark, any other inline element one node. The position is its first character.
 * - Lists, blockquote, table rows: block child `i`.
 * - `pre > code`, leaves, components/slots whose comark source is not tracked (inside
 *   inline content or tables): no counterpart.
 *
 * `pos` of an exact block result is right before the node (NodeSelection / `pos + 1`
 * for the cursor); of an inline result its first character. Every step that finds no
 * counterpart ends the walk: `exact: false`, `pos` = start of the top-level block
 * (clamped into the document).
 *
 * The walk assumes stored index i is bridged index i. Where the bridge renumbers a
 * level (inline runs next to blocks wrapped in a `p`, a `"\n"` after a hard break
 * dropped, missed MDC close markers repaired), the stored and bridged trees cannot be
 * told apart from the editor side (stored `[p(Text, a), p]` and `[Text, a, p]` bridge to
 * the same tree), so `labelMinimarkBody` leaves those levels unlabelled and no such path
 * reaches this function: a click there resolves to the labelled ancestor. Paths built
 * by hand for such a level can land on another node.
 *
 * Remaining blind spot: adjacent identical marks (ProseMirror merges them). Confirm
 * with `confirmPosText` when the clicked text is known.
 */
export function tiptapPosForPath(doc: ProseMirrorNode, path: number[], tree: MarkdownDocument): PagePos {
  const offset = doc.firstChild?.type.name === 'frontmatter' ? 1 : 0
  const blocks = childrenOf(doc, -1).slice(offset)
  const fallback = (index: number): PagePos => {
    const block = blocks[Math.min(Math.max(index, 0), blocks.length - 1)]
    return { pos: block ? block.pos : 0, exact: false }
  }

  const [stored, ...rest] = path
  if (stored === undefined) return fallback(0)

  // comarkToTiptap drops top-level text, comments and shiki `style` elements.
  const kept = (node: MarkdownNode) => typeof node !== 'string' && !isComment(node) && !(isElement(node) && getTag(node) === 'style')
  const topSource = tree.nodes[stored]
  const top = tree.nodes.slice(0, stored).filter(kept).length
  if (topSource === undefined || !kept(topSource)) return fallback(top)
  if (!blocks[top]) return fallback(top)

  let target: Target = { kind: 'block', node: blocks[top]!.node, pos: blocks[top]!.pos, source: asElement(topSource) }
  for (const index of rest) {
    const next = storedChild(target, index)
    if (!next) return fallback(top)
    target = next
  }

  if (target.kind === 'rows') return fallback(top)
  return { pos: target.kind === 'block' ? target.pos : target.segment.pos, exact: true }
}

const squash = (text: string) => text.replace(/\s+/g, '')

/**
 * Guard for the blind spots above: when the clicked element's text is known, an exact
 * result whose editor text does not start with it falls back to its top-level block.
 * A safety net, not proof: `startsWith` also accepts a wrong node whose text happens to
 * start with the same text (e.g. an earlier twin paragraph).
 */
export function confirmPosText(doc: ProseMirrorNode, result: PagePos, text: string): PagePos {
  const expected = squash(text)
  if (!result.exact || !expected) return result
  const actual = squash(doc.textBetween(result.pos, doc.content.size, '\n', '\n'))
  if (actual.startsWith(expected)) return result
  const $pos = doc.resolve(result.pos)
  return { pos: $pos.depth === 0 ? result.pos : $pos.before(1), exact: false }
}
