import { describe, it, expect, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { parseMarkdown as parseWithMdc } from '@nuxtjs/mdc/runtime'
import { compressTree } from '@nuxt/content/runtime'
import type { Editor, JSONContent } from '@tiptap/core'
import type { Node as ProseMirrorNode, Schema } from '@tiptap/pm/model'
import type { MarkdownDocument } from 'comark'
import type { DatabaseItem } from 'nuxt-studio/app'
import { documentFromContent, ensureComarkBody } from '../../../../module/src/runtime/utils/document'
import { markdownRootFromComarkTree } from '../../../../module/src/runtime/utils/document/legacy'
import { STUDIO_NODE_ATTR, labelMinimarkBody, parseNodePath } from '../../../../module/src/runtime/utils/studio-labels'
import { comarkToTiptap } from '../../../src/utils/tiptap/comarkToTiptap'
import { confirmPosText, tiptapPosForPath } from '../../../src/utils/page-focus'
import { createEditor } from '../../utils/editor'

type StoredNode = string | [string | null, Record<string, unknown>, ...StoredNode[]]
interface StoredBody { type: 'minimark', value: StoredNode[] }

const fixture = (name: string) => readFileSync(new URL(`../../fixtures/click-to-edit/${name}.md`, import.meta.url), 'utf8')

/** What the site renders: the body as stored in SQLite. */
const pipelines = {
  // host.document.db.create → db.upsert: comark parse, stored as minimark.
  studio: async (md: string): Promise<StoredBody> => {
    const document = await documentFromContent('content:page.md', md, { compress: true }) as DatabaseItem
    return markdownRootFromComarkTree(document.body as unknown as MarkdownDocument) as unknown as StoredBody
  },
  // @nuxt/content build: @nuxtjs/mdc parse, compressed.
  build: async (md: string): Promise<StoredBody> => {
    const { body } = await parseWithMdc(md, { highlight: false, toc: false })
    return compressTree(body) as unknown as StoredBody
  },
}

/** What the editor shows: legacy bridge (db read boundary) → comarkToTiptap, as ContentEditorTipTap does. */
function treeOf(stored: StoredBody): MarkdownDocument {
  const document = ensureComarkBody({ id: 'content:page.md', extension: 'md', stem: 'page', meta: {}, body: stored } as unknown as DatabaseItem)
  return document.body as unknown as MarkdownDocument
}

const tiptapJsonOf = (stored: StoredBody): JSONContent => comarkToTiptap(treeOf(stored))

const editors: Editor[] = []
afterEach(() => editors.splice(0).forEach(editor => editor.destroy()))

function editorDocOf(stored: StoredBody): ProseMirrorNode {
  const editor = createEditor(tiptapJsonOf(stored))
  editors.push(editor)
  return editor.state.doc
}

const squash = (text: string) => text.replace(/\s+/g, '')

function storedText(node: StoredNode): string {
  if (typeof node === 'string') return node
  if (node[0] === null) return ''
  return (node.slice(2) as StoredNode[]).map(storedText).join('')
}

function labelledElements(stored: StoredBody): Array<{ path: string, tag: string, text: string }> {
  const out: Array<{ path: string, tag: string, text: string }> = []
  const visit = (node: StoredNode) => {
    if (!Array.isArray(node) || node[0] === null) return
    // Levels the bridge renumbers are left unlabelled on purpose.
    const path = node[1]?.[STUDIO_NODE_ATTR] as string | undefined
    if (path) out.push({ path, tag: node[0], text: storedText(node) })
    ;(node.slice(2) as StoredNode[]).forEach(visit)
  }
  ;(labelMinimarkBody(stored).value).forEach(visit)
  return out
}

const textFrom = (doc: ProseMirrorNode, pos: number) => doc.textBetween(pos, doc.content.size, '\n', '\n')

/**
 * Oracle: run the labelled body through the same bridge. Labels survive as props/mark
 * attrs in the TipTap JSON, so the position of the first JSON node carrying a label is
 * where that stored node landed. Sizes follow ProseMirror (leaf = 1, text = length).
 */
function oraclePositions(stored: StoredBody, schema: Schema): Map<string, number> {
  const positions = new Map<string, number>()
  const labelOf = (node: JSONContent): string | undefined => {
    const attrs = node.attrs as { props?: Record<string, string>, [STUDIO_NODE_ATTR]?: string } | undefined
    return attrs?.props?.[STUDIO_NODE_ATTR] ?? attrs?.[STUDIO_NODE_ATTR]
  }
  const size = (node: JSONContent): number => {
    if (node.type === 'text') return node.text!.length
    if (schema.nodes[node.type!]!.isLeaf) return 1
    return 2 + (node.content || []).reduce((sum, child) => sum + size(child), 0)
  }
  const walk = (node: JSONContent, pos: number) => {
    const label = labelOf(node)
    if (label && !positions.has(label)) positions.set(label, pos)
    for (const mark of node.marks || []) {
      const markLabel = (mark.attrs as Record<string, string> | undefined)?.[STUDIO_NODE_ATTR]
      if (markLabel && !positions.has(markLabel)) positions.set(markLabel, pos)
    }
    let childPos = node.type === 'doc' ? 0 : pos + 1
    for (const child of node.content || []) {
      walk(child, childPos)
      childPos += size(child)
    }
  }
  walk(tiptapJsonOf(labelMinimarkBody(stored)), -1)
  return positions
}

function topLevelStart(doc: ProseMirrorNode, pos: number): number {
  const $pos = doc.resolve(pos)
  return $pos.depth === 0 ? pos : $pos.before(1)
}

describe.each(Object.keys(pipelines) as Array<keyof typeof pipelines>)('tiptapPosForPath (%s pipeline)', (pipeline) => {
  const store = pipelines[pipeline]

  describe.each(['home', 'welkom'])('%s fixture', (name) => {
    it('lands exactly on every labelled node with text, where the bridge put it', async () => {
      const stored = await store(fixture(name))
      const doc = editorDocOf(stored)
      const tree = treeOf(stored)
      const oracle = oraclePositions(stored, doc.type.schema)
      const elements = labelledElements(stored).filter(element => squash(element.text))
      expect(elements.length).toBeGreaterThan(3)

      for (const element of elements) {
        const result = tiptapPosForPath(doc, parseNodePath(element.path)!, tree)
        expect(result, `${element.tag} @ ${element.path}`).toEqual({ pos: oracle.get(element.path), exact: true })
        expect(squash(textFrom(doc, result.pos)).startsWith(squash(element.text)), `${element.tag} @ ${element.path}`).toBe(true)
      }
    })
  })

  it('tells two paragraphs with identical text apart', async () => {
    const md = fixture('welkom').replace('## Wat is er nieuw?', 'Dubbel.\n\nDubbel.\n\n## Wat is er nieuw?')
    const stored = await store(md)
    const doc = editorDocOf(stored)
    const twins = labelledElements(stored).filter(element => element.text === 'Dubbel.')
    expect(twins).toHaveLength(2)

    const [first, second] = twins.map(twin => tiptapPosForPath(doc, parseNodePath(twin.path)!, treeOf(stored)))
    expect(first!.exact && second!.exact).toBe(true)
    expect(first!.pos).not.toBe(second!.pos)
    expect(second!.pos).toBeGreaterThan(first!.pos)
    expect(doc.nodeAt(first!.pos)!.textContent).toBe('Dubbel.')
    expect(doc.nodeAt(second!.pos)!.textContent).toBe('Dubbel.')
  })

  it('lands on a link inside a paragraph (inline mark), not on the paragraph', async () => {
    const stored = await store(fixture('welkom'))
    const doc = editorDocOf(stored)
    const link = labelledElements(stored).find(element => element.tag === 'a')!
    const result = tiptapPosForPath(doc, parseNodePath(link.path)!, treeOf(stored))
    expect(result.exact).toBe(true)
    expect(textFrom(doc, result.pos).startsWith('Neem contact met ons op')).toBe(true)
    expect(doc.resolve(result.pos).parent.type.name).toBe('paragraph')
  })

  it('maps a node the bridge drops to the enclosing top-level block, not exact', async () => {
    // `pre > code`: the stored `code` element becomes the text of a codeBlock.
    const md = `Intro\n\n::hero\nTekst\n\n\`\`\`ts\nconst a = 1\n\`\`\`\n::\n`
    const stored = await store(md)
    const doc = editorDocOf(stored)
    const code = labelledElements(stored).find(element => element.tag === 'code')!
    const hero = labelledElements(stored).find(element => element.tag === 'hero')!
    const result = tiptapPosForPath(doc, parseNodePath(code.path)!, treeOf(stored))
    expect(result.exact).toBe(false)
    expect(result.pos).toBe(tiptapPosForPath(doc, parseNodePath(hero.path)!, treeOf(stored)).pos)
    expect(doc.nodeAt(result.pos)!.attrs.tag).toBe('hero')
  })

  it('treats a path past the document as not exact and stays inside the document', async () => {
    const stored = await store(fixture('welkom'))
    const doc = editorDocOf(stored)
    for (const path of [[99], [0, 99], [3, 99, 0], []]) {
      const result = tiptapPosForPath(doc, path, treeOf(stored))
      expect(result.exact).toBe(false)
      expect(result.pos).toBe(topLevelStart(doc, result.pos))
      expect(doc.nodeAt(result.pos)).not.toBeNull()
    }
  })
})

const stressCases: Record<string, string> = {
  marks: 'Een **vet *schuin* stuk** en `code` en [link](/a) en ~~weg~~.\n\nRegel  \nnieuwe regel',
  adjacentLinks: '[a](/x)[b](/y) en [c](/z)',
  nestedList: '- een\n  - twee\n  - drie\n- vier',
  looseList: '- een\n\n- twee',
  ordered: '1. een\n2. twee',
  quote: '> Citaat\n>\n> twee',
  table: '| a | b |\n| - | - |\n| c | **d** |\n| e | f |',
  image: '![alt](/i.jpg)\n\nTekst',
  imageInline: 'Tekst ![alt](/i.jpg) meer',
  comment: '<!-- note -->\n\nNa commentaar\n\n## Kop',
  heroMixed: '::hero\nTekst met [link](/x)\n\n## Kop\n::',
  heroTitleFirst: '::hero\n#title\nTitel\n\n#default\nBody\n::',
  heroTextOnly: '::hero\nAlleen tekst met **vet**\n::',
  slotTwoParas: '::hero\n#title\nEen\n\nTwee\n::\n\nNa',
  inlineComponent: 'Tekst :badge[Nieuw]{color="red"} meer',
  nestedComponent: '::cards\n  :::card{title="A"}\n  Tekst [link](/x)\n  :::\n::',
  codeBlock: '```ts\nconst a = 1\n```\n\nNa',
  rule: 'Een\n\n---\n\nTwee',
  emoji: 'Hoi :smile: daar [link](/x)',
  heroInlineThenBlock: '::hero\nText [a](/x)\n\nBlok\n::',
  heroInlineThenTitle: '::hero\nText [a](/x)\n#title\nTitel\n::',
  listItemInlineThenList: '- een **vet**\n  - twee',
  hardBreakThenLink: 'Regel  \n[link](/x) na',
}

describe.each(Object.keys(pipelines) as Array<keyof typeof pipelines>)('tiptapPosForPath on varied markdown (%s pipeline)', (pipeline) => {
  it.each(Object.entries(stressCases))('%s: every exact result is where the bridge put the node', async (_, md) => {
    const stored = await pipelines[pipeline](md)
    const doc = editorDocOf(stored)
    const tree = treeOf(stored)
    const oracle = oraclePositions(stored, doc.type.schema)

    for (const element of labelledElements(stored)) {
      const result = tiptapPosForPath(doc, parseNodePath(element.path)!, tree)
      const label = `${element.tag} @ ${element.path}`
      if (!result.exact) {
        expect(result.pos, label).toBe(topLevelStart(doc, result.pos))
        continue
      }
      if (oracle.has(element.path)) {
        expect(result.pos, label).toBe(oracle.get(element.path))
        continue
      }
      // Tables, hard breaks and inline code drop their attrs in the bridge: no oracle, check the text.
      expect(squash(textFrom(doc, result.pos)).startsWith(squash(element.text)), label).toBe(true)
    }
  })
})

describe('top-level comment before the blocks', () => {
  it('keeps later paths exact: comarkToTiptap drops the comment, the stored index still counts it', async () => {
    // compressTree drops comments, so the comment is put in the stored body by hand.
    const compressed = compressTree((await parseWithMdc('Een\n\n## Kop\n\nTwee', { highlight: false, toc: false })).body) as unknown as StoredBody
    const stored: StoredBody = { ...compressed, value: [[null, {}, ' note '], ...compressed.value] }
    const doc = editorDocOf(stored)
    const tree = treeOf(stored)
    const oracle = oraclePositions(stored, doc.type.schema)

    for (const element of labelledElements(stored)) {
      const result = tiptapPosForPath(doc, parseNodePath(element.path)!, tree)
      expect(result, `${element.tag} @ ${element.path}`).toEqual({ pos: oracle.get(element.path), exact: true })
      expect(doc.nodeAt(result.pos)!.textContent).toBe(element.text)
    }
    expect(tiptapPosForPath(doc, [0], tree).exact).toBe(false)
  })
})

describe('a level the bridge regroups (inline run next to a block → wrapped in a p)', () => {
  // Stored hero children ['Text ', a, p] become [p(Text, a), p] in the editor's tree.
  const stored: StoredBody = { type: 'minimark', value: [['hero', {}, 'Text ', ['a', { href: '/x' }, 'link'], ['p', {}, 'Blok']]] }

  it('the raw stored index would point at the wrong node, so the link carries no label', () => {
    const doc = editorDocOf(stored)
    const tree = treeOf(stored)
    const wrong = tiptapPosForPath(doc, [0, 1], tree)
    expect(doc.nodeAt(wrong.pos)?.textContent).toBe('Blok')

    const labelled = labelledElements(stored)
    expect(labelled.map(element => `${element.tag}@${element.path}`)).toEqual(['hero@0'])
    // The click then resolves to the labelled ancestor: the whole hero.
    const hero = tiptapPosForPath(doc, parseNodePath(labelled[0]!.path)!, tree)
    expect(hero.exact).toBe(true)
    expect(doc.nodeAt(hero.pos)!.attrs.tag).toBe('hero')
  })
})

describe('template before the default content (@nuxtjs/mdc erases `#default`)', () => {
  const md = '::hero\n#title\nTitel\n\n#default\nBody\n::'

  it('lands on the right slot', async () => {
    const stored = await pipelines.build(md)
    const doc = editorDocOf(stored)
    const [title, body] = labelledElements(stored).filter(element => element.tag === 'template' || element.text === 'Body')
    expect(title!.text).toBe('Titel')
    expect(body!.text).toBe('Body')

    const onTitle = tiptapPosForPath(doc, parseNodePath(title!.path)!, treeOf(stored))
    expect(onTitle.exact).toBe(true)
    expect(doc.nodeAt(onTitle.pos)!.attrs.name).toBe('title')
    const onBody = tiptapPosForPath(doc, parseNodePath(body!.path)!, treeOf(stored))
    expect(onBody.exact).toBe(true)
    expect(doc.nodeAt(onBody.pos)!.textContent).toBe('Body')
  })
})

describe('tables', () => {
  it('maps tbody rows past the header row', async () => {
    const stored = await pipelines.build(stressCases.table!)
    const doc = editorDocOf(stored)
    const rows = labelledElements(stored).filter(element => element.tag === 'tr')
    expect(rows.map(row => row.text)).toEqual(['ab', 'cd', 'ef'])
    for (const row of rows) {
      const result = tiptapPosForPath(doc, parseNodePath(row.path)!, treeOf(stored))
      expect(result.exact).toBe(true)
      expect(doc.nodeAt(result.pos)!.type.name).toBe('tableRow')
      expect(doc.nodeAt(result.pos)!.textContent).toBe(row.text)
    }
    const thead = labelledElements(stored).find(element => element.tag === 'thead')!
    expect(tiptapPosForPath(doc, parseNodePath(thead.path)!, treeOf(stored)).exact).toBe(false)
  })
})

describe('confirmPosText', () => {
  it('keeps a match and falls back to the top-level block on a text mismatch', async () => {
    const stored = await pipelines.studio(fixture('home'))
    const doc = editorDocOf(stored)
    const title = labelledElements(stored).find(element => element.text === 'Welkom op onze website' && element.tag === 'template')!
    const result = tiptapPosForPath(doc, parseNodePath(title.path)!, treeOf(stored))

    expect(confirmPosText(doc, result, ' Welkom op\n onze website ')).toEqual(result)
    expect(confirmPosText(doc, result, 'Iets anders')).toEqual({ pos: topLevelStart(doc, result.pos), exact: false })
    expect(confirmPosText(doc, result, '')).toEqual(result)
  })
})
