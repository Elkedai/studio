import { describe, it, expect } from 'vitest'
import type { RuleContext } from '@tiptap/extension-drag-handle'
import { excludeFrontmatterRule } from '../../../../src/utils/tiptap/drag-handle'

const ctx = (name: string) => ({ node: { type: { name } } }) as unknown as RuleContext

describe('excludeFrontmatterRule', () => {
  it('excludes the frontmatter (Page Settings) node: it is not a block you move', () => {
    expect(excludeFrontmatterRule.evaluate(ctx('frontmatter'))).toBe(1000)
  })

  it('leaves other nodes alone', () => {
    expect(excludeFrontmatterRule.evaluate(ctx('paragraph'))).toBe(0)
    expect(excludeFrontmatterRule.evaluate(ctx('element'))).toBe(0)
  })
})
