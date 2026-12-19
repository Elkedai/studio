import { titleCase } from 'scule'

// Elkedai: maps the top-level blocks of the page editor to the sections the site renders.
// Block N of the document body is child N of the site's [data-content-id] wrapper.

interface SectionNode {
  type: { name: string }
  attrs: Record<string, unknown>
  childCount: number
}

interface SectionDoc {
  childCount: number
  child: (index: number) => SectionNode
}

function hasFrontmatter(doc: SectionDoc): boolean {
  return doc.childCount > 0 && doc.child(0).type.name === 'frontmatter'
}

/** Index of the body block for a top-level editor index, or null for the frontmatter / out of range. */
export function sectionIndex(doc: SectionDoc, topIndex: number): number | null {
  if (topIndex < 0 || topIndex >= doc.childCount) return null
  if (!hasFrontmatter(doc)) return topIndex
  return topIndex === 0 ? null : topIndex - 1
}

/** Number of body blocks: without the frontmatter and without the trailing empty paragraph the editor keeps. */
export function sectionCount(doc: SectionDoc): number {
  let count = doc.childCount - (hasFrontmatter(doc) ? 1 : 0)
  const last = doc.childCount > 0 ? doc.child(doc.childCount - 1) : undefined
  if (last && last.type.name === 'paragraph' && last.childCount === 0) count--
  return Math.max(count, 0)
}

const NODE_LABELS: Record<string, string> = {
  paragraph: 'Tekst',
  heading: 'Kop',
  bulletList: 'Lijst',
  orderedList: 'Lijst',
  image: 'Afbeelding',
}

/** Label shown on the site next to the highlighted section: the block name the editor shows. */
export function sectionLabel(node: SectionNode): string {
  if (node.type.name === 'element' && typeof node.attrs.tag === 'string') {
    return titleCase(node.attrs.tag).replace(/^U /, '')
  }
  return NODE_LABELS[node.type.name] ?? 'Blok'
}

/** Studio overlays a click may land in while editing a block: its properties popover, menus, dialogs. */
const KEEP_HIGHLIGHT_SELECTOR = '[data-reka-popper-content-wrapper], [role="menu"], [role="dialog"], [role="listbox"]'

/**
 * Whether a click (its composed path) keeps the section outline: inside the editor (the cursor then
 * moves it) or inside a Studio popover/menu. Anywhere else, such as empty panel space or the site, clears it.
 */
export function keepsSectionHighlight(path: readonly unknown[], editorDom: unknown): boolean {
  return path.some(node => node === editorDom
    || (typeof (node as Element)?.matches === 'function' && (node as Element).matches(KEEP_HIGHLIGHT_SELECTOR)))
}
