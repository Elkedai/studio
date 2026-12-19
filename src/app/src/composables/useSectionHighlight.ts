import { Extension } from '@tiptap/core'
import type { Node as PMNode } from '@tiptap/pm/model'
import { useStudio } from './useStudio'
import { keepsSectionHighlight, sectionCount, sectionIndex, sectionLabel } from '../utils/section-highlight'

// Elkedai: tells the host which site section belongs to the block being edited
// (studio.elkedai.highlight). The page editor sets the file; element views reuse it.

let activeFsPath: string | null = null

export function useSectionHighlight() {
  const { host } = useStudio()
  const enabled = Boolean(host.meta.elkedai?.highlight)

  function highlightAt(doc: PMNode, pos: number) {
    if (!enabled || !activeFsPath) return
    const topIndex = doc.resolve(Math.min(Math.max(pos, 0), doc.content.size)).index(0)
    const index = sectionIndex(doc, topIndex)
    if (index === null) {
      host.ui.clearSectionHighlight()
      return
    }
    host.ui.highlightSection(activeFsPath, index, sectionCount(doc), sectionLabel(doc.child(topIndex)))
  }

  function setFile(fsPath: string | null) {
    if (activeFsPath !== fsPath) host.ui.clearSectionHighlight()
    activeFsPath = fsPath
  }

  const extension = Extension.create({
    name: 'elkedaiSectionHighlight',
    onSelectionUpdate({ editor }) {
      if (editor.isFocused) highlightAt(editor.state.doc, editor.state.selection.from)
    },
    onFocus({ editor }) {
      highlightAt(editor.state.doc, editor.state.selection.from)
    },
    // A click outside the editor and Studio's popovers (empty panel space, top bar, the site) clears the outline.
    onCreate() {
      const editorDom = this.editor.view.dom
      const onPointerDown = (event: PointerEvent) => {
        if (!keepsSectionHighlight(event.composedPath(), editorDom)) host.ui.clearSectionHighlight()
      }
      document.addEventListener('pointerdown', onPointerDown, true)
      this.storage.stop = () => document.removeEventListener('pointerdown', onPointerDown, true)
    },
    onDestroy() {
      this.storage.stop?.()
    },
    addStorage() {
      return { stop: undefined as undefined | (() => void) }
    },
  })

  return { enabled, highlightAt, setFile, extension }
}
