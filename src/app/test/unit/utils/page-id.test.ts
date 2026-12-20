import { describe, it, expect } from 'vitest'
import { newPageId, withPageId, freshPageIdForDuplicate, wantsPageId, PAGE_ID_PATTERN } from '../../../src/utils/page-id'

describe('newPageId', () => {
  it('matches the format and is unique', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newPageId()))
    expect(ids.size).toBe(500)
    for (const id of ids) expect(id).toMatch(PAGE_ID_PATTERN)
  })
})

describe('withPageId', () => {
  // pageId is the first frontmatter key (Studio writes it there too: generate.ts pageIdFirst); the rest keeps its order.
  it('puts pageId first and keeps the rest', () => {
    expect(withPageId('---\ntitle: X\n---\n\nBody', 'p_abcdefghij')).toBe('---\npageId: p_abcdefghij\ntitle: X\n---\n\nBody')
    expect(withPageId('---\ntitle: X\ndescription: D\nseo:\n  noindex: true\n---\nB', 'p_abcdefghij'))
      .toBe('---\npageId: p_abcdefghij\ntitle: X\ndescription: D\nseo:\n  noindex: true\n---\nB')
  })
  it('replaces an existing id, also one further down', () => {
    expect(withPageId('---\ntitle: X\npageId: p_0000000000\nfoo: 1\n---\nBody', 'p_abcdefghij'))
      .toBe('---\npageId: p_abcdefghij\ntitle: X\nfoo: 1\n---\nBody')
  })
  it('adds frontmatter to a body-only file', () => {
    expect(withPageId('Body\n', 'p_abcdefghij')).toBe('---\npageId: p_abcdefghij\n---\nBody\n')
  })
  it('handles CRLF', () => {
    expect(withPageId('---\r\ntitle: X\r\nseo: {}\r\n---\r\nBody', 'p_abcdefghij')).toBe('---\r\npageId: p_abcdefghij\r\ntitle: X\r\nseo: {}\r\n---\r\nBody')
  })
  it('does not touch pageId-like text in the body', () => {
    const out = withPageId('---\ntitle: X\n---\npageId: nope', 'p_abcdefghij')
    expect(out).toBe('---\npageId: p_abcdefghij\ntitle: X\n---\npageId: nope')
  })
  it('keeps blank lines inside block values', () => {
    expect(withPageId('---\ntitle: X\nabstract: |\n  a\n\n  b\nzeta: 1\n---\nB', 'p_abcdefghij'))
      .toBe('---\npageId: p_abcdefghij\ntitle: X\nabstract: |\n  a\n\n  b\nzeta: 1\n---\nB')
  })
  it('defaults to a fresh id', () => {
    expect(withPageId('x')).toMatch(/^---\npageId: p_[a-z0-9]{10}\n---\nx$/)
  })
})

describe('freshPageIdForDuplicate', () => {
  it('replaces the id of a source that has one', () => {
    const src = '---\npageId: p_abcdefghij\ntitle: X\n---\nBody'
    const out = freshPageIdForDuplicate(src)
    expect(out).not.toBe(src)
    expect(out).toMatch(/^---\npageId: p_[a-z0-9]{10}\ntitle: X\n---\nBody$/)
    expect(out).not.toContain('p_abcdefghij')
  })
  it('leaves a source without id untouched', () => {
    const src = '---\ntitle: X\n---\nBody'
    expect(freshPageIdForDuplicate(src)).toBe(src)
  })
})

describe('wantsPageId', () => {
  it('is true for markdown in pages/ and directly in blog/', () => {
    expect(wantsPageId('pages/1.over-ons/x.md')).toBe(true)
    expect(wantsPageId('blog/post.md')).toBe(true)
  })
  it('is false elsewhere', () => {
    expect(wantsPageId('blog/sub/post.md')).toBe(false)
    expect(wantsPageId('data/x.md')).toBe(false)
    expect(wantsPageId('pages/x.yml')).toBe(false)
  })
})

describe('withPageId edge cases', () => {
  it('fills empty frontmatter', () => {
    expect(withPageId('---\n---\nBody', 'p_abcdefghij')).toBe('---\npageId: p_abcdefghij\n---\nBody')
  })
  it('replaces an id that is the last key', () => {
    expect(withPageId('---\ntitle: X\npageId: p_0000000000\n---\nB', 'p_abcdefghij')).toBe('---\npageId: p_abcdefghij\ntitle: X\n---\nB')
  })
})
