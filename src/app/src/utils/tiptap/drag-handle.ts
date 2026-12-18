import type { RuleContext } from '@tiptap/extension-drag-handle'

/** Page Settings (the frontmatter node) always sits at the top of the page: no drag handle on it. */
export const excludeFrontmatterRule = {
  id: 'excludeFrontmatterNode',
  evaluate: (ctx: RuleContext) => ctx.node.type.name === 'frontmatter' ? 1000 : 0,
}
