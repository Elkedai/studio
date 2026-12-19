/**
 * Elkedai: what the drag handle is positioned against. TipTap measures the DOM element it found under the mouse,
 * which next to a block card (in the gutter) can be an empty element at the card's edge: the handle then sits
 * above the card. Measuring the DOM of the node it actually grabs puts it at that block's header row.
 */
export function nodeReference(
  view: { nodeDOM: (pos: number) => unknown },
  pos: number | null,
  isElement: (dom: unknown) => dom is { getBoundingClientRect: () => DOMRect } = (dom): dom is HTMLElement => dom instanceof HTMLElement,
): { getBoundingClientRect: () => DOMRect } | null {
  if (pos == null || pos < 0) return null
  const dom = view.nodeDOM(pos)
  if (!isElement(dom)) return null
  return { getBoundingClientRect: () => dom.getBoundingClientRect() }
}
