import { describe, expect, it } from 'vitest'
import { checkTrees, findDanglingPageRefs, findDuplicatePageIds, findMissingPageIds } from '../../src/runtime/content/shared/checks'
import { layout } from './fixture'

const file = (fsPath: string, id: string | null, body = '') => ({ fsPath, text: `---\ntitle: x\n${id ? `pageId: ${id}\n` : ''}---\n${body}\n` })

describe('content checks', () => {
  it('findDuplicatePageIds returns ids used by more than one page or post', () => {
    const files = [
      file('collections/pages/nl/a.md', 'p_aaaaaaaaaa'),
      file('collections/pages/nl/1.b/c.md', 'p_aaaaaaaaaa'),
      file('blog/x.md', 'p_bbbbbbbbbb'),
      file('collections/pages/nl/d.md', 'p_cccccccccc'),
      file('collections/pages/nl/e.md', null),
      file('settings.yml', null),
    ]
    expect(findDuplicatePageIds(layout, files)).toEqual(['p_aaaaaaaaaa'])
    expect(findDuplicatePageIds(layout, files.slice(2))).toEqual([])
    expect(findDuplicatePageIds(layout, [file('collections/pages/nl/a.md', 'p_aaaaaaaaaa'), file('blog/a.md', 'p_aaaaaaaaaa')])).toEqual(['p_aaaaaaaaaa'])
  })

  it('findDanglingPageRefs reports refs to unknown ids in md and yml', () => {
    const files = [
      file('collections/pages/nl/a.md', 'p_aaaaaaaaaa', 'see [x](/_p/p_aaaaaaaaaa#f) and [y](/_p/p_zzzzzzzzzz?x=1)'),
      { fsPath: 'navigation.yml', text: 'main:\n  - to: /_p/p_qqqqqqqqqq\n  - to: /_p/p_aaaaaaaaaa\n' },
      { fsPath: 'image.png', text: '/_p/p_nnnnnnnnnn' },
    ]
    expect(findDanglingPageRefs(layout, files)).toEqual([
      { fsPath: 'collections/pages/nl/a.md', pageId: 'p_zzzzzzzzzz' },
      { fsPath: 'navigation.yml', pageId: 'p_qqqqqqqqqq' },
    ])
  })

  it('findDanglingPageRefs also checks menu items (entry: <pageId> in trees/navigation/)', () => {
    const files = [
      file('collections/pages/nl/a.md', 'p_aaaaaaaaaa'),
      { fsPath: 'trees/navigation/main.yaml', text: 'tree:\n  - id: x1\n    entry: p_aaaaaaaaaa\n    children:\n      - id: x2\n        entry: "p_zzzzzzzzzz"\n' },
      { fsPath: 'other.yml', text: 'entry: p_qqqqqqqqqq\n' },
    ]
    expect(findDanglingPageRefs(layout, files)).toEqual([{ fsPath: 'trees/navigation/main.yaml', pageId: 'p_zzzzzzzzzz' }])
  })

  it('findMissingPageIds lists pages and posts without a valid pageId', () => {
    const files = [
      file('collections/pages/nl/ok.md', 'p_aaaaaaaaaa'),
      file('blog/ok.md', 'p_bbbbbbbbbb'),
      file('collections/pages/nl/1.x/missing.md', null),
      file('blog/missing.md', null),
      file('collections/pages/nl/bad.md', 'P_NOPE'),
      { fsPath: 'collections/pages/nl/empty.md', text: '---\npageId:\n---\n' },
      { fsPath: 'collections/pages/nl/body-only.md', text: 'Body\n' },
      file('blog/sub/skip.md', null),
      file('settings.yml', null),
      { fsPath: 'navigation.yml', text: 'main: []\n' },
    ]
    expect(findMissingPageIds(layout, files)).toEqual([
      'collections/pages/nl/1.x/missing.md', 'blog/missing.md', 'collections/pages/nl/bad.md', 'collections/pages/nl/empty.md', 'collections/pages/nl/body-only.md',
    ])
  })

  it('checkTrees: one entry per collection with the problems of its order file', () => {
    const fsPaths = ['collections/pages/nl/index.md', 'collections/pages/nl/contact.md', 'collections/diensten/nl/video.md', 'collections/diensten/nl/web.md']
    const trees: Record<string, unknown> = {
      'trees/collections/nl/pages.yaml': { tree: ['contact'] },
      'trees/collections/nl/diensten.yaml': { tree: ['web'] },
      'trees/collections/nl/portfolio.yaml': { tree: [] },
      'trees/collections/nl/team.yaml': 'not a tree',
    }
    expect(checkTrees(layout, fsPaths, f => trees[f])).toEqual([
      { file: 'trees/collections/nl/pages.yaml', problems: [] },
      { file: 'trees/collections/nl/diensten.yaml', problems: ['/video ontbreekt'] },
      { file: 'trees/collections/nl/portfolio.yaml', problems: [] },
      { file: 'trees/collections/nl/team.yaml', problems: ['tree moet een lijst zijn'] },
    ])
  })
})
