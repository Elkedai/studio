import { describe, it, expect, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import type { Editor } from '@tiptap/core'
import type { Node as ProseMirrorNode } from '@tiptap/pm/model'
import type { MarkdownDocument } from 'comark'
import type { DatabaseItem } from 'nuxt-studio/app'
import { documentFromContent, ensureComarkBody } from '../../../../module/src/runtime/utils/document'
import { markdownRootFromComarkTree } from '../../../../module/src/runtime/utils/document/legacy'
import { comarkToTiptap } from '../../../src/utils/tiptap/comarkToTiptap'
import { chooseLinkAction, createPageSelectBinding, editPageTarget, linkDestination, linkMenuKeys, linkMenuTarget, onPageSelect, placeLinkMenu, planPageSelect, propsFocusRequest } from '../../../src/composables/usePageSelect'
import type { PageSelectDeps } from '../../../src/composables/usePageSelect'
import { StudioFeature } from '../../../src/types'
import type { PageSelectPayload, TreeItem } from '../../../src/types'
import { createEditor } from '../../utils/editor'

const tabCalls: string[] = []
let tabHook = () => {}
vi.mock('../../../src/composables/useEditorTabs', () => ({
  useEditorTabs: () => ({ activateBody: () => {
      tabCalls.push('activateBody')
      tabHook()
    } }),
}))

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/click-to-edit/${name}.md`, import.meta.url), 'utf8')

const editors: Editor[] = []
afterEach(() => editors.splice(0).forEach(editor => editor.destroy()))

/** Stored body (as the site renders it) → bridged comark tree, as ContentEditorTipTap gets it. */
async function treeOf(markdown: string): Promise<MarkdownDocument> {
  const document = await documentFromContent('content:page.md', markdown, { compress: true }) as DatabaseItem
  const stored = markdownRootFromComarkTree(document.body as unknown as MarkdownDocument)
  const bridged = ensureComarkBody({ id: 'content:page.md', extension: 'md', stem: 'page', meta: {}, body: stored } as unknown as DatabaseItem)
  return bridged.body as unknown as MarkdownDocument
}

/** The TipTap doc ContentEditorTipTap builds from that tree. */
async function loadMarkdown(markdown: string, { hasNuxtUI = false } = {}): Promise<{ doc: ProseMirrorNode, tree: MarkdownDocument }> {
  const tree = await treeOf(markdown)
  const editor = createEditor(comarkToTiptap(tree, { hasNuxtUI }))
  editors.push(editor)
  return { doc: editor.state.doc, tree }
}

const load = (name: string) => loadMarkdown(fixture(name))

const textAt = (doc: ProseMirrorNode, pos: number, length: number) => doc.textBetween(pos, pos + length)

describe('planPageSelect', () => {
  it('puts the caret at the clicked offset in prose text', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [0], offset: 3 }, doc, tree)
    expect(plan.kind).toBe('text')
    expect(textAt(doc, plan.pos, 7)).toBe('hebben ')
  })

  it('never puts the caret past the end of the clicked text', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [1], offset: 9999 }, doc, tree)
    expect(plan.kind).toBe('text')
    const $pos = doc.resolve(plan.pos)
    expect($pos.parent.textContent).toBe('Wat is er nieuw?')
    expect(plan.pos).toBe($pos.end())
  })

  it('starts at the node without an offset', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [1] }, doc, tree)
    expect(plan).toMatchObject({ kind: 'text' })
    expect(textAt(doc, plan.pos, 3)).toBe('Wat')
  })

  it('opens a prop field on the component block', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [0], field: 'image' }, doc, tree)
    expect(plan).toMatchObject({ kind: 'field', field: 'image' })
    expect(doc.nodeAt(plan.pos)?.attrs.tag).toBe('hero')
  })

  it('opens a prop field on a nested component', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [1, 1], field: 'title' }, doc, tree)
    expect(plan).toMatchObject({ kind: 'field', field: 'title' })
    const node = doc.nodeAt(plan.pos)
    expect(node?.attrs.tag).toBe('card')
    expect(node?.attrs.props?.title).toBe('Voorbeeld 2')
  })

  it('puts the caret in the named slot of the component', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [0], field: 'slot:title', offset: 4 }, doc, tree)
    expect(plan.kind).toBe('text')
    expect(textAt(doc, plan.pos, 6)).toBe('om op ')
    const $pos = doc.resolve(plan.pos)
    expect($pos.node($pos.depth - 1).attrs.name).toBe('title')
  })

  it('clamps a slot offset to the end of the slot text', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [0], field: 'slot:title', offset: 9999 }, doc, tree)
    expect(plan.kind).toBe('text')
    const $pos = doc.resolve(plan.pos)
    expect($pos.parent.textContent).toBe('Welkom op onze website')
    expect(plan.pos).toBe($pos.end())
  })

  it('selects the component when the slot does not exist', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [0], field: 'slot:nope' }, doc, tree)
    expect(plan.kind).toBe('block')
    expect(doc.nodeAt(plan.pos)?.attrs.tag).toBe('hero')
  })

  it('selects the whole block without a 1:1 counterpart (exact: false)', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [1, 0, 7], field: 'title' }, doc, tree)
    expect(plan.kind).toBe('block')
    expect(doc.nodeAt(plan.pos)?.attrs.tag).toBe('cards')
  })

  it('selects a block without its own text (component container)', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [1] }, doc, tree)
    expect(plan.kind).toBe('block')
    expect(doc.nodeAt(plan.pos)?.attrs.tag).toBe('cards')
  })

  it('puts the caret in the text of a list item', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [2, 1], offset: 5 }, doc, tree)
    expect(plan.kind).toBe('text')
    expect(textAt(doc, plan.pos, 6)).toBe('ontact')
    const $pos = doc.resolve(plan.pos)
    expect($pos.node($pos.depth - 1).type.name).toBe('listItem')
  })

  it('puts the caret in the text of a table cell', async () => {
    const { doc, tree } = await loadMarkdown('| a | b |\n|---|---|\n| een | twee |\n')
    const plan = planPageSelect({ path: [0, 1, 0, 1], offset: 2 }, doc, tree)
    expect(plan.kind).toBe('text')
    expect(textAt(doc, plan.pos, 2)).toBe('ee')
    const $pos = doc.resolve(plan.pos)
    expect($pos.node($pos.depth - 1).type.name).toBe('tableCell')
  })

  it('puts the caret at the offset in an inline run (link)', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [3, 1], offset: 5, text: 'Neem contact met ons op' }, doc, tree)
    expect(plan.kind).toBe('text')
    expect(textAt(doc, plan.pos, 7)).toBe('contact')
  })

  it('selects a callout block for a prop field (its view has no props focus)', async () => {
    const { doc, tree } = await loadMarkdown('::tip\n---\ncolor: info\n---\nHallo\n::\n', { hasNuxtUI: true })
    expect(doc.child(1).type.name).toBe('u-callout')
    const plan = planPageSelect({ path: [0], field: 'color' }, doc, tree)
    expect(plan.kind).toBe('block')
  })
})

describe('planPageSelect: text fingerprint (stale page labels)', () => {
  const intro = 'We hebben onze website vernieuwd. Hij is sneller, beter leesbaar op je telefoon en makkelijker te bedienen met het toetsenbord.'

  it('keeps the caret when the text matches (whitespace-insensitive)', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [0], offset: 3, text: intro.replace(/ /g, '\n  ') }, doc, tree)
    expect(plan.kind).toBe('text')
  })

  it('selects the top-level block when a prose text does not match', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [0], offset: 3, text: 'Wat is er nieuw?' }, doc, tree)
    expect(plan.kind).toBe('block')
    expect(doc.nodeAt(plan.pos)?.textContent).toBe(intro)
  })

  it('selects the top-level block when a list item text does not match', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [2, 1], offset: 2, text: 'Een overzichtelijk menu' }, doc, tree)
    expect(plan.kind).toBe('block')
    expect(doc.nodeAt(plan.pos)?.type.name).toBe('bulletList')
  })

  it('selects the top-level block when an inline run text does not match', async () => {
    const { doc, tree } = await load('welkom')
    const plan = planPageSelect({ path: [3, 1], offset: 2, text: 'Vragen' }, doc, tree)
    expect(plan.kind).toBe('block')
    expect(doc.nodeAt(plan.pos)?.type.name).toBe('paragraph')
  })

  it('keeps a slot caret when the slot text matches', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [0], field: 'slot:title', offset: 4, text: 'Welkom op onze website' }, doc, tree)
    expect(plan.kind).toBe('text')
  })

  it('selects the component when the slot text does not match', async () => {
    const { doc, tree } = await load('home')
    const plan = planPageSelect({ path: [0], field: 'slot:title', offset: 4, text: 'Voorbeeldsectie' }, doc, tree)
    expect(plan.kind).toBe('block')
    expect(doc.nodeAt(plan.pos)?.attrs.tag).toBe('hero')
  })
})

describe('editPageTarget', () => {
  const FILE = 'pages/welkom.md'

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    propsFocusRequest.value = null
  })

  function payload(overrides: Partial<PageSelectPayload> = {}): PageSelectPayload {
    return { fsPath: FILE, path: [1], rect: { x: 0, y: 0, width: 0, height: 0 }, ...overrides }
  }

  function fakeDeps(select: (fsPath: string) => Promise<unknown> = async () => {}) {
    const selectItemByFsPath = vi.fn(select)
    const deps: PageSelectDeps = {
      context: { currentFeature: { value: StudioFeature.Content }, switchFeature: vi.fn(async () => {}) },
      documentTree: { root: { value: [{ fsPath: FILE, name: 'welkom', type: 'file' } as TreeItem] }, selectItemByFsPath },
      ui: { open: vi.fn() },
    }
    return { deps, selectItemByFsPath }
  }

  /** A real editor bound like ContentEditorTipTap binds it. */
  async function bindEditor(fsPath = FILE, { busy = false } = {}) {
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => setTimeout(callback, 0))
    const tree = await treeOf(fixture('welkom'))
    const binding = createPageSelectBinding()
    const editor = createEditor(comarkToTiptap(tree), [binding.extension])
    editors.push(editor)
    // A headless editor never mounts a view: emit the `create` event the mounted UEditor emits.
    editor.emit('create', { editor })
    binding.sync(fsPath, () => tree, () => busy)
    return { editor, binding }
  }

  const selectedText = (editor: Editor) => editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.from + 3)

  it('opens the file without navigating and puts the caret on the spot', async () => {
    const { editor } = await bindEditor()
    const { deps, selectItemByFsPath } = fakeDeps()
    await editPageTarget(payload({ path: [1], offset: 4 }), deps)
    expect(selectItemByFsPath).toHaveBeenCalledWith(FILE, { navigate: false })
    expect(deps.ui.open).toHaveBeenCalled()
    expect(selectedText(editor)).toBe('is ')
  })

  it('activates the body tab before the selection moves', async () => {
    const { editor } = await bindEditor()
    tabCalls.length = 0
    const before = editor.state.selection.from
    let selectionAtActivation = -1
    tabHook = () => {
      selectionAtActivation = editor.state.selection.from
    }
    const { deps } = fakeDeps()
    await editPageTarget(payload({ path: [1], offset: 4 }), deps)
    expect(tabCalls).toEqual(['activateBody'])
    expect(selectionAtActivation).toBe(before)
    expect(editor.state.selection.from).not.toBe(before)
    tabHook = () => {}
  })

  it('selects the whole block while the editor is converting', async () => {
    const { editor } = await bindEditor(FILE, { busy: true })
    const { deps } = fakeDeps()
    await editPageTarget(payload({ path: [1], offset: 4 }), deps)
    expect(editor.state.selection.toJSON()).toMatchObject({ type: 'node' })
    expect(editor.state.doc.nodeAt(editor.state.selection.from)?.textContent).toBe('Wat is er nieuw?')
  })

  it('only applies the latest of overlapping clicks', async () => {
    const { editor } = await bindEditor()
    let releaseFirst!: () => void
    const first = fakeDeps(() => new Promise<void>((resolve) => {
      releaseFirst = resolve
    }))
    const firstClick = editPageTarget(payload({ path: [1], offset: 4 }), first.deps)
    await editPageTarget(payload({ path: [0], offset: 3 }), fakeDeps().deps)
    releaseFirst()
    await firstClick
    expect(selectedText(editor)).toBe('heb')
  })

  it('warns and keeps the open file for an unknown file', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { deps, selectItemByFsPath } = fakeDeps()
    await editPageTarget(payload({ fsPath: 'pages/onbekend.md' }), deps)
    expect(selectItemByFsPath).not.toHaveBeenCalled()
    expect(deps.ui.open).not.toHaveBeenCalled()
    expect(warn).toHaveBeenCalled()
  })

  it('gives up when the editor never shows the file', async () => {
    const { editor } = await bindEditor('pages/ander.md')
    const before = editor.state.selection.from
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.useFakeTimers()
    const { deps } = fakeDeps()
    const done = editPageTarget(payload({ path: [1], offset: 4 }), deps)
    await vi.advanceTimersByTimeAsync(5000)
    await done
    expect(warn).toHaveBeenCalled()
    expect(editor.state.selection.from).toBe(before)
  })

  it('drops a props-focus request nobody takes', async () => {
    await bindEditor()
    const { deps } = fakeDeps()
    // Hero-less fixture: path [1] is a heading, so build a field plan on a component file instead.
    const tree = await treeOf(fixture('home'))
    const binding = createPageSelectBinding()
    const editor = createEditor(comarkToTiptap(tree), [binding.extension])
    editors.push(editor)
    editor.emit('create', { editor })
    binding.sync('pages/home.md', () => tree, () => false)
    deps.documentTree.root.value.push({ fsPath: 'pages/home.md', name: 'home', type: 'file' } as TreeItem)
    await editPageTarget(payload({ fsPath: 'pages/home.md', path: [0], field: 'image' }), deps)
    expect(propsFocusRequest.value).toBeNull()
    expect(editor.state.selection.toJSON()).toMatchObject({ type: 'node' })
  })

  /** Spies on the editor's `focus` command (TipTap focuses in a later animation frame). */
  function spyFocus(editor: Editor) {
    // chain() reads the command manager's own snapshot of the commands (private in the types).
    const commands = (editor as unknown as { commandManager: { rawCommands: Record<string, (...args: unknown[]) => unknown> } }).commandManager.rawCommands
    const focus = vi.fn(commands.focus!)
    commands.focus = focus
    return focus
  }

  it('focuses the editor for a text target', async () => {
    const { editor } = await bindEditor()
    const focus = spyFocus(editor)
    await editPageTarget(payload({ path: [1], offset: 4 }), fakeDeps().deps)
    expect(focus).toHaveBeenCalled()
  })

  it('leaves the focus to the props field for a prop field (the editor never takes it back)', async () => {
    await bindEditor()
    const { deps } = fakeDeps()
    const tree = await treeOf(fixture('home'))
    const binding = createPageSelectBinding()
    const editor = createEditor(comarkToTiptap(tree), [binding.extension])
    editors.push(editor)
    editor.emit('create', { editor })
    binding.sync('pages/home.md', () => tree, () => false)
    deps.documentTree.root.value.push({ fsPath: 'pages/home.md', name: 'home', type: 'file' } as TreeItem)
    const focus = spyFocus(editor)
    await editPageTarget(payload({ fsPath: 'pages/home.md', path: [0], field: 'image' }), deps)
    expect(focus).not.toHaveBeenCalled()
    expect(editor.state.selection.toJSON()).toMatchObject({ type: 'node' })
  })
})

describe('linkMenuKeys', () => {
  it('moves between the two items with the arrow keys, wrapping around', () => {
    expect(linkMenuKeys('ArrowDown', 0)).toEqual({ index: 1 })
    expect(linkMenuKeys('ArrowDown', 1)).toEqual({ index: 0 })
    expect(linkMenuKeys('ArrowUp', 1)).toEqual({ index: 0 })
    expect(linkMenuKeys('ArrowUp', 0)).toEqual({ index: 1 })
  })

  it('jumps to the first and last item with Home and End', () => {
    expect(linkMenuKeys('Home', 1)).toEqual({ index: 0 })
    expect(linkMenuKeys('End', 0)).toEqual({ index: 1 })
  })

  it('chooses the focused item with Enter and Space', () => {
    expect(linkMenuKeys('Enter', 0)).toEqual({ choose: 0 })
    expect(linkMenuKeys(' ', 1)).toEqual({ choose: 1 })
  })

  it('closes with Escape and Tab', () => {
    expect(linkMenuKeys('Escape', 0)).toEqual({ close: true })
    expect(linkMenuKeys('Tab', 1)).toEqual({ close: true })
  })

  it('ignores other keys', () => {
    expect(linkMenuKeys('a', 0)).toBeNull()
    expect(linkMenuKeys('ArrowLeft', 0)).toBeNull()
  })
})

describe('linkDestination', () => {
  const base = 'https://site.test/over-ons?x=1'

  it('routes same-origin links through the site router', () => {
    expect(linkDestination('/contact', base)).toEqual({ kind: 'route', path: '/contact' })
    expect(linkDestination('https://site.test/a/b?c=d#e', base)).toEqual({ kind: 'route', path: '/a/b?c=d#e' })
    expect(linkDestination('team', base)).toEqual({ kind: 'route', path: '/team' })
    expect(linkDestination('#contact', base)).toEqual({ kind: 'route', path: '/over-ons?x=1#contact' })
  })

  it('opens other origins, other schemes and files as the link itself', () => {
    expect(linkDestination('https://example.org/x', base)).toEqual({ kind: 'external', url: 'https://example.org/x' })
    expect(linkDestination('mailto:info@site.test', base)).toEqual({ kind: 'external', url: 'mailto:info@site.test' })
    expect(linkDestination('/brochure.pdf', base)).toEqual({ kind: 'external', url: 'https://site.test/brochure.pdf' })
  })

  it('gives nothing for an unparsable link', () => {
    expect(linkDestination('http://[', base)).toBeNull()
  })

  it('refuses script, data and other unsafe schemes', () => {
    expect(linkDestination('javascript:alert(1)', base)).toBeNull()
    expect(linkDestination('JAVASCRIPT:alert(1)', base)).toBeNull()
    expect(linkDestination(' javascript:alert(1)', base)).toBeNull()
    expect(linkDestination('data:text/html,<script>alert(1)</script>', base)).toBeNull()
    expect(linkDestination('vbscript:msgbox(1)', base)).toBeNull()
    expect(linkDestination('blob:https://site.test/1234', base)).toBeNull()
    expect(linkDestination('file:///etc/passwd', base)).toBeNull()
  })

  it('refuses schemes hidden by tabs, newlines or mixed case', () => {
    expect(linkDestination('java\tscript:alert(1)', base)).toBeNull()
    expect(linkDestination('java\nscript:alert(1)', base)).toBeNull()
    expect(linkDestination('  JaVaScRiPt:alert(1)', base)).toBeNull()
  })

  it('treats protocol-relative links as external on https', () => {
    const destination = linkDestination('//evil.com/x', base)
    expect(destination).toEqual({ kind: 'external', url: 'https://evil.com/x' })
    expect(new URL((destination as { url: string }).url).origin).toBe('https://evil.com')
  })

  it('allows mailto and tel', () => {
    expect(linkDestination('tel:+31201234567', base)).toEqual({ kind: 'external', url: 'tel:+31201234567' })
  })

  it('keeps dotted routes internal; only known file extensions are files', () => {
    expect(linkDestination('/blog/release-1.2', base)).toEqual({ kind: 'route', path: '/blog/release-1.2' })
    expect(linkDestination('/v2.0', base)).toEqual({ kind: 'route', path: '/v2.0' })
    expect(linkDestination('/files/report.DOCX', base)).toEqual({ kind: 'external', url: 'https://site.test/files/report.DOCX' })
  })
})

describe('chooseLinkAction', () => {
  const link: PageSelectPayload = { fsPath: 'pages/home.md', path: [0], field: 'ctaLabel', link: '/contact', rect: { x: 0, y: 0, width: 0, height: 0 } }
  const actions = () => ({ edit: vi.fn(async () => {}), navigateTo: vi.fn(), open: vi.fn(), base: 'https://site.test/' })

  it('"Bewerken" takes the edit path with the clicked target', async () => {
    const deps = actions()
    await chooseLinkAction(0, link, deps)
    expect(deps.edit).toHaveBeenCalledWith(link)
    expect(deps.navigateTo).not.toHaveBeenCalled()
  })

  it('"Naar pagina" navigates the site router for an internal link', async () => {
    const deps = actions()
    await chooseLinkAction(1, link, deps)
    expect(deps.navigateTo).toHaveBeenCalledWith('/contact')
    expect(deps.edit).not.toHaveBeenCalled()
  })

  it('"Naar pagina" opens an external link in a new tab with noopener', async () => {
    const deps = actions()
    await chooseLinkAction(1, { ...link, link: 'https://example.org/' }, deps)
    expect(deps.open).toHaveBeenCalledWith('https://example.org/', '_blank', 'noopener,noreferrer')
    expect(deps.navigateTo).not.toHaveBeenCalled()
  })

  it('"Naar pagina" does nothing for a javascript: link', async () => {
    const deps = actions()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await chooseLinkAction(1, { ...link, link: 'javascript:alert(1)' }, deps)
    expect(deps.open).not.toHaveBeenCalled()
    expect(deps.navigateTo).not.toHaveBeenCalled()
  })

  it('resolves a relative link against the document it was in', async () => {
    const deps = actions()
    await chooseLinkAction(1, { ...link, link: 'team', base: 'https://site.test/over-ons/' }, deps)
    expect(deps.navigateTo).toHaveBeenCalledWith('/over-ons/team')
  })
})

describe('placeLinkMenu', () => {
  const viewport = { width: 1000, height: 800 }
  const size = { width: 160, height: 80 }

  it('opens below the link, aligned with its left edge', () => {
    expect(placeLinkMenu({ x: 100, y: 200, width: 80, height: 20 }, size, viewport)).toEqual({ left: 100, top: 224 })
  })

  it('flips above the link when there is no room below', () => {
    expect(placeLinkMenu({ x: 100, y: 740, width: 80, height: 20 }, size, viewport)).toEqual({ left: 100, top: 656 })
  })

  it('stays inside the viewport', () => {
    expect(placeLinkMenu({ x: 950, y: 200, width: 40, height: 20 }, size, viewport)).toEqual({ left: 832, top: 224 })
    expect(placeLinkMenu({ x: -50, y: -100, width: 40, height: 20 }, size, viewport)).toEqual({ left: 8, top: 8 })
  })
})

describe('onPageSelect with a link', () => {
  afterEach(() => {
    linkMenuTarget.value = null
  })

  const deps = (): PageSelectDeps => ({
    context: { currentFeature: { value: StudioFeature.Content }, switchFeature: vi.fn(async () => {}) },
    documentTree: { root: { value: [] }, selectItemByFsPath: vi.fn(async () => {}) },
    ui: { open: vi.fn() },
  })

  it('opens the link menu instead of the editor', async () => {
    const d = deps()
    const payload: PageSelectPayload = { fsPath: 'pages/home.md', path: [0], link: '/contact', rect: { x: 1, y: 2, width: 3, height: 4 } }
    await onPageSelect(payload, d)
    expect(linkMenuTarget.value).toEqual(payload)
    expect(d.documentTree.selectItemByFsPath).not.toHaveBeenCalled()
  })

  it('closes the link menu on a click that is not a link', async () => {
    linkMenuTarget.value = { fsPath: 'pages/home.md', path: [0], link: '/contact', rect: { x: 0, y: 0, width: 0, height: 0 } }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    await onPageSelect({ fsPath: 'pages/unknown.md', path: [0], rect: { x: 0, y: 0, width: 0, height: 0 } }, deps())
    expect(linkMenuTarget.value).toBeNull()
  })
})
