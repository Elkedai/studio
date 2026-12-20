import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { Transaction } from '@tiptap/pm/state'

// Elkedai: the frontmatter node (extensions/frontmatter.ts) is always the first node of the doc (comarkToTiptap).
export const FRONTMATTER_NODE_NAME = 'frontmatter'

export function findFrontmatterNode(doc: ProseMirrorNode): { node: ProseMirrorNode, pos: number } | null {
  const first = doc.firstChild
  return first?.type.name === FRONTMATTER_NODE_NAME ? { node: first, pos: 0 } : null
}

/** Sets the frontmatter attr on `tr` (one undoable step, like the NodeView's updateAttributes); null without the node. */
export function setFrontmatter(tr: Transaction, frontmatter: Record<string, unknown>): Transaction | null {
  const found = findFrontmatterNode(tr.doc)
  if (!found) return null
  return tr.setNodeMarkup(found.pos, undefined, { ...found.node.attrs, frontmatter })
}
