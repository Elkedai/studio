import type { RuleContext } from '@tiptap/extension-drag-handle'

/** Page Settings (the frontmatter node) always sits at the top of the page: no drag handle on it. */
export const excludeFrontmatterRule = {
  id: 'excludeFrontmatterNode',
  evaluate: (ctx: RuleContext) => ctx.node.type.name === 'frontmatter' ? 1000 : 0,
}

/**
 * Elkedai: where the drag handle goes (floating-ui `offset`, placement `left-start`). Next to text it keeps Nuxt UI's
 * default: 8px left of the node, top-aligned on nodes taller than 40px, centred otherwise. On a component block
 * (a design system card, st.css `.st-block`) it lands inside the card on the grip column: 1px border + 4px head
 * padding from the card's left edge, 7px from its top (border, padding and the 44px head centring a 32px grip).
 */
export const BLOCK_GRIP_INSET = { left: 5, top: 7 }

export function dragHandleOffset(
  onBlock: boolean,
  rects: { reference: { height: number }, floating: { width: number, height: number } },
): { mainAxis: number, alignmentAxis: number } {
  if (onBlock) return { mainAxis: -(BLOCK_GRIP_INSET.left + rects.floating.width), alignmentAxis: BLOCK_GRIP_INSET.top }
  const blockHeight = rects.reference.height
  if (blockHeight > 40) return { mainAxis: 8, alignmentAxis: 0 }
  return { mainAxis: 8, alignmentAxis: (blockHeight - rects.floating.height) / 2 }
}
