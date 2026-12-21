import { describe, it, expect } from 'vitest'
import { folderLabel, navCrumbOwner, rootNavKey, showStudioTabs } from '../../../src/utils/breadcrumb'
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

describe('navCrumbOwner', () => {
  const groups = [
    {
      label: 'Content',
      items: [
        {
          label: 'Collecties',
          children: [
            { label: 'Pagina\'s', action: { type: 'folder' as const, name: 'collections/pages' } },
            { label: 'Diensten', action: { type: 'folder' as const, name: 'collections/services' } },
          ],
        },
        { label: 'Globals', action: { type: 'folder' as const, name: 'globals' } },
        { label: 'Instellingen', action: { type: 'file' as const, name: 'globals/settings.yml' } },
        { label: 'Media', action: { type: 'media' as const } },
      ],
    },
  ]

  it('finds the sub-item and its section for a page in its folder', () => {
    const owner = navCrumbOwner(groups, 'collections/pages/nl/werkwijze.md')
    expect(owner?.section).toBe('Collecties')
    expect(owner?.item.label).toBe('Pagina\'s')
  })

  it('prefers the most specific entry', () => {
    expect(navCrumbOwner(groups, 'globals/settings.yml')?.item.label).toBe('Instellingen')
    expect(navCrumbOwner(groups, 'globals/footer.yml')?.item.label).toBe('Globals')
  })

  it('does not match a folder by name prefix only', () => {
    expect(navCrumbOwner(groups, 'collections/pages-old/a.md')).toBeNull()
  })
})
