import { describe, expect, it, vi } from 'vitest'
import { pageRefTarget } from '../../src/runtime/content/server/redirect'

describe('pageRefTarget (/_p/<pageId>)', () => {
  it('redirects a known id to its path, keeping the query', async () => {
    expect(await pageRefTarget('p_abcdefghij', '?a=1', async () => '/x')).toEqual({ status: 302, location: '/x?a=1' })
    expect(await pageRefTarget('p_abcdefghij', '', async () => '/')).toEqual({ status: 302, location: '/' })
  })

  it('404 for an unknown id', async () => {
    expect(await pageRefTarget('p_zzzzzzzzzz', '', async () => null)).toEqual({ status: 404 })
  })

  it('404 for an invalid id without looking it up', async () => {
    const find = vi.fn(async () => '/x')
    expect(await pageRefTarget('nope', '', find)).toEqual({ status: 404 })
    expect(find).not.toHaveBeenCalled()
  })
})

describe('contentCollections + firstPath', async () => {
  const { contentCollections, firstPath } = await import('../../src/runtime/content/server/redirect')
  const { layout } = await import('./fixture')

  it('page collections first, then the flat sections', () => {
    expect(contentCollections(layout)).toEqual(['pages', 'diensten', 'portfolio', 'team', 'posts', 'faq'])
  })

  it('finds an id that only the last collection (faq) has', async () => {
    const seen: string[] = []
    const path = await firstPath(contentCollections(layout), async (name) => {
      seen.push(name)
      return name === 'faq' ? '/faq/x' : null
    })
    expect(path).toBe('/faq/x')
    expect(seen).toEqual(['pages', 'diensten', 'portfolio', 'team', 'posts', 'faq'])
    expect(await firstPath(['a', 'b'], async () => null)).toBeNull()
  })
})
