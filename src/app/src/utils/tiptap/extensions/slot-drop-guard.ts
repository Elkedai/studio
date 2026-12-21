import { Extension } from '@tiptap/core'
import type { Node as PMNode, Slice } from '@tiptap/pm/model'
import { NodeSelection, Plugin, PluginKey } from '@tiptap/pm/state'
import { dropPoint } from '@tiptap/pm/transform'

// `element` accepts `block*`, so drops can bypass slots and land directly inside the component.
export function dropWouldLandInElement(doc: PMNode, coordPos: number, slice: Slice): boolean {
  if (!slice.content.size) {
    return false
  }
  const $pos = doc.resolve(dropPoint(doc, coordPos, slice) ?? coordPos)
  return $pos.parent.type.name === 'element'
}

/**
 * Elkedai: a drop that would land directly inside a component element (between its slots, or on a collapsed
 * card) goes beside that element instead: before it when the drop point is in its first half, after it otherwise.
 * Returns that position, or null when the drop does not land in an element.
 */
export function dropBesideElement(doc: PMNode, coordPos: number, slice: Slice): number | null {
  if (!slice.content.size) {
    return null
  }
  const target = dropPoint(doc, coordPos, slice) ?? coordPos
  const $pos = doc.resolve(target)
  if ($pos.parent.type.name !== 'element') {
    return null
  }
  return target - $pos.start() <= $pos.end() - target ? $pos.before() : $pos.after()
}

export const SlotDropGuard = Extension.create({
  name: 'slotDropGuard',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key: new PluginKey('slotDropGuard'),
        props: {
          handleDrop(view, event, slice, moved) {
            const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
            if (!coords) return false
            const insertAt = dropBesideElement(view.state.doc, coords.pos, slice)
            if (insertAt === null) return false

            const { selection } = view.state
            // A block dropped beside itself, or into its own content, stays where it is.
            if (moved && insertAt >= selection.from && insertAt <= selection.to) return true

            const tr = view.state.tr
            if (moved) tr.deleteSelection()
            const pos = tr.mapping.map(insertAt)
            tr.replaceRange(pos, pos, slice)
            const inserted = tr.doc.nodeAt(pos)
            if (inserted && NodeSelection.isSelectable(inserted)) tr.setSelection(NodeSelection.create(tr.doc, pos))
            view.dispatch(tr.scrollIntoView())
            return true
          },
        },
      }),
    ]
  },
})
