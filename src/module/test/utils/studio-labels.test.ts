import { describe, it, expect } from 'vitest'
import {
  STUDIO_FIELD_ATTR,
  STUDIO_FILE_ATTR,
  STUDIO_NODE_ATTR,
  labelMinimarkBody,
  parseNodePath,
} from '../../src/runtime/utils/studio-labels'

const body = {
  type: 'minimark',
  value: [
    ['hero', { ctaLabel: 'Over ons' }, ['p', {}, 'Intro'], ['template', { 'v-slot:title': '' }, ['p', {}, 'Welkom']]],
    ['ul', {}, ['li', {}, 'Een'], ['li', {}, 'Twee']],
    ['p', {}, 'Vragen? ', ['a', { href: '/contact' }, 'Neem contact op'], '.'],
    [null, {}, 'a comment'],
  ],
  toc: { title: '', searchDepth: 2, depth: 2, links: [] },
}

describe('studio labels', () => {
  it('exposes the attribute names', () => {
    expect(STUDIO_NODE_ATTR).toBe('data-studio-node')
    expect(STUDIO_FILE_ATTR).toBe('data-studio-file')
    expect(STUDIO_FIELD_ATTR).toBe('data-studio-field')
  })

  it('stamps every element with its stored path, nested ones included', () => {
    const labelled = labelMinimarkBody(body)
    const [hero, ul, p, comment] = labelled.value as never[][]

    expect(hero[1]).toEqual({ 'ctaLabel': 'Over ons', 'data-studio-node': '0' })
    expect((hero[2] as never[])[1]).toEqual({ 'data-studio-node': '0.0' })
    const slot = hero[3] as never[]
    expect(slot[1]).toEqual({ 'v-slot:title': '', 'data-studio-node': '0.1' })
    expect((slot[2] as never[])[1]).toEqual({ 'data-studio-node': '0.1.0' })
    expect((ul[3] as never[])[1]).toEqual({ 'data-studio-node': '1.1' })
    // Text children count: the link is the second child of the paragraph.
    expect((p[3] as never[])[1]).toEqual({ 'href': '/contact', 'data-studio-node': '2.1' })
    expect(p[2]).toBe('Vragen? ')
    expect(comment).toEqual([null, {}, 'a comment'])
    expect(labelled.toc).toEqual(body.toc)
  })

  it('does not mutate the input', () => {
    const before = structuredClone(body)
    labelMinimarkBody(body)
    expect(body).toEqual(before)
  })

  it('leaves non-minimark values untouched', () => {
    expect(labelMinimarkBody(null)).toBeNull()
    const other = { type: 'root', children: [] }
    expect(labelMinimarkBody(other)).toBe(other)
    const notMinimark = { type: 'something-else', value: [['p', {}, 'x']] }
    expect(labelMinimarkBody(notMinimark)).toBe(notMinimark)
  })

  describe('levels the legacy bridge renumbers stay unlabelled (a click there selects the labelled ancestor)', () => {
    const minimark = (...value: unknown[]) => ({ type: 'minimark', value })
    const labelsOf = (body: { value: unknown[] }): string[] => {
      const out: string[] = []
      const visit = (node: unknown) => {
        if (!Array.isArray(node) || node[0] === null) return
        const label = (node[1] as Record<string, string>)?.[STUDIO_NODE_ATTR]
        if (label) out.push(`${node[0]}@${label}`)
        node.slice(2).forEach(visit)
      }
      body.value.forEach(visit)
      return out
    }

    it('inline next to block children: normalizeMdcChildren wraps the inline run in a p', () => {
      const body = minimark(
        ['hero', {}, 'Text ', ['a', { href: '/x' }, 'link'], ['p', {}, 'Blok']],
        ['ul', {}, ['li', {}, 'een ', ['strong', {}, 'vet'], ['ul', {}, ['li', {}, 'twee']]]],
        ['p', {}, 'Los'],
      )
      expect(labelsOf(labelMinimarkBody(body))).toEqual(['hero@0', 'ul@1', 'li@1.0', 'p@2'])
    })

    it('blocks only, or inline only, keep their labels', () => {
      const body = minimark(['hero', {}, ['p', {}, 'Een'], ['template', { 'v-slot:title': '' }, ['p', {}, 'Titel']]], ['card', {}, 'Tekst ', ['a', {}, 'link']])
      expect(labelsOf(labelMinimarkBody(body))).toEqual(['hero@0', 'p@0.0', 'template@0.1', 'p@0.1.0', 'card@1', 'a@1.1'])
    })

    it('a bare newline after a hard break: the bridge drops it', () => {
      const body = minimark(['p', {}, 'Regel', ['br', {}], '\n', ['a', { href: '/x' }, 'link']], ['p', {}, 'Regel', ['br', {}], '\nnog', ['a', { href: '/x' }, 'link']])
      expect(labelsOf(labelMinimarkBody(body))).toEqual(['p@0', 'p@1', 'br@1.1', 'a@1.3'])
    })

    it('inline next to blocks at the root: nothing is labelled', () => {
      expect(labelsOf(labelMinimarkBody(minimark('Los', ['p', {}, 'Een'])))).toEqual([])
    })

    it('a missed MDC close marker (repaired by moving siblings up): nothing is labelled', () => {
      const body = minimark(['p', {}, 'Voor'], ['tabs', {}, ['pre', {}, ['code', {}, 'x']], ['p', {}, '::'], ['p', {}, 'Gevangen']])
      expect(labelsOf(labelMinimarkBody(body))).toEqual([])
    })
  })

  it('parses node paths', () => {
    expect(parseNodePath('0')).toEqual([0])
    expect(parseNodePath('1.0.12')).toEqual([1, 0, 12])
    for (const bad of ['', '1.', '.1', '-1', 'a', '1..2', '01', '1.02', ' 1']) {
      expect(parseNodePath(bad)).toBeNull()
    }
  })
})
