import { Extension } from '@tiptap/core'

/**
 * Elkedai: the drag handle only repositions on mouse moves and doc changes. When the layout shifts
 * without either (Page Settings or a block folding open), it stays next to the old spot. Hide it as
 * soon as the editor changes height; the next hover shows it at the right block again.
 */
export const DragHandleReset = Extension.create({
  name: 'elkedaiDragHandleReset',

  onCreate() {
    const dom = this.editor.view.dom
    let height = dom.getBoundingClientRect().height
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const next = dom.getBoundingClientRect().height
        if (next === height || this.editor.isDestroyed) return
        height = next
        this.editor.view.dispatch(this.editor.state.tr.setMeta('hideDragHandle', true).setMeta('addToHistory', false))
      })
    })
    observer.observe(dom)
    this.storage.stop = () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  },

  onDestroy() {
    this.storage.stop?.()
  },

  addStorage() {
    return { stop: undefined as undefined | (() => void) }
  },
})
