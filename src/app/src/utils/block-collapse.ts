/**
 * Elkedai fork: component blocks in the page editor start collapsed and open when the cursor goes inside them
 * (click on the page, slash insert, search). True when the selection lies within the block's content: strictly
 * after its opening and before its closing token, so a selection around the whole block (select all) does not count.
 */
export function selectionInBlock(selection: { from: number, to: number }, pos: number | undefined, nodeSize: number): boolean {
  if (typeof pos !== 'number') return false
  return selection.from > pos && selection.to < pos + nodeSize
}
