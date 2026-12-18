import { describe, it, expect } from 'vitest'
import { folderLabel, rootNavKey, showStudioTabs } from '../../../src/utils/breadcrumb'
import type { TreeItem } from '../../../src/types'

const folder = (fsPath: string, name: string) => ({ type: 'directory', fsPath, name, children: [], prefix: null }) as unknown as TreeItem

describe('folderLabel', () => {
  it('uses the configured label for a folder path', () => {
    expect(folderLabel(folder('pages', 'pages'), { pages: 'Pagina\'s' })).toBe('Pagina\'s')
  })

  it('falls back to the item name without a configured label', () => {
    expect(folderLabel(folder('blog', 'blog'), { pages: 'Pagina\'s' })).toBe('blog')
    expect(folderLabel(folder('blog', 'blog'), undefined)).toBe('blog')
  })

  it('only matches the exact path, not a nested folder with the same name', () => {
    expect(folderLabel(folder('docs/pages', 'pages'), { pages: 'Pagina\'s' })).toBe('pages')
  })
})

describe('rootNavKey', () => {
  it('maps the media root (public/) to the media nav label', () => {
    expect(rootNavKey('public')).toBe('media')
  })

  it('keeps other roots as they are, lowercased', () => {
    expect(rootNavKey('content')).toBe('content')
    expect(rootNavKey('Content')).toBe('content')
  })
})

describe('showStudioTabs', () => {
  it('shows the Content/Media tabs by default', () => {
    expect(showStudioTabs(undefined)).toBe(true)
    expect(showStudioTabs({})).toBe(true)
  })

  it('hides them with elkedai.tabs: false', () => {
    expect(showStudioTabs({ tabs: false })).toBe(false)
  })
})
