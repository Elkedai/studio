import type { Editor, JSONContent } from '@tiptap/core'
import { describe, test, expect, afterEach } from 'vitest'
import { EditorState, type Transaction } from '@tiptap/pm/state'
import { history, undo } from '@tiptap/pm/history'
import { createEditor } from '../../../utils/editor'
import { findFrontmatterNode, setFrontmatter } from '../../../../src/utils/tiptap/frontmatter-node'

const paragraph = (text: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text }] })

describe('frontmatter-node', () => {
  let editor: Editor | undefined

  afterEach(() => {
    editor?.destroy()
    editor = undefined
  })

  test('finds the frontmatter node at the start of the doc', () => {
    editor = createEditor({ type: 'doc', content: [
      { type: 'frontmatter', attrs: { frontmatter: { title: 'Drone' } } },
      paragraph('Body'),
    ] })

    const found = findFrontmatterNode(editor.state.doc)

    expect(found?.pos).toBe(0)
    expect(found?.node.attrs.frontmatter).toEqual({ title: 'Drone' })
  })

  test('returns null without a frontmatter node', () => {
    editor = createEditor({ type: 'doc', content: [paragraph('Body')] })

    expect(findFrontmatterNode(editor.state.doc)).toBeNull()
    expect(setFrontmatter(editor.state.tr, { title: 'x' })).toBeNull()
  })

  test('setFrontmatter replaces the frontmatter attr in one undoable step', () => {
    editor = createEditor({ type: 'doc', content: [
      { type: 'frontmatter', attrs: { frontmatter: { title: 'Drone' } } },
      paragraph('Body'),
    ] })

    // Headless test editor has no plugins mounted: run the transaction on a state with ProseMirror history.
    let state = EditorState.create({ doc: editor.state.doc, plugins: [history()] })
    state = state.apply(setFrontmatter(state.tr, { title: 'Drone 2', seo: { title: 'S' } })!)

    expect(findFrontmatterNode(state.doc)?.node.attrs.frontmatter).toEqual({ title: 'Drone 2', seo: { title: 'S' } })
    expect(state.doc.lastChild?.textContent).toBe('Body')

    function dispatch(tr: Transaction) {
      state = state.apply(tr)
    }
    expect(undo(state, dispatch)).toBe(true)
    expect(findFrontmatterNode(state.doc)?.node.attrs.frontmatter).toEqual({ title: 'Drone' })
  })
})
