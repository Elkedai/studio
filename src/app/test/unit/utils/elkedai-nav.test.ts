import { describe, it, expect } from 'vitest'
import { firstNavAction, resolveNavTarget } from '../../../src/utils/elkedai-nav'
import type { TreeItem } from '../../../src/types'

const dir = (fsPath: string) => ({ name: fsPath, fsPath, type: 'directory', prefix: null, children: [] }) as TreeItem
const file = (fsPath: string) => ({ name: fsPath.replace(/\..+$/, ''), fsPath, type: 'file', prefix: null }) as TreeItem
const root = [dir('pages'), dir('blog'), file('settings.yml'), file('navigation.yml')]

describe('resolveNavTarget', () => {
  it('finds a root folder by its path', () => {
    expect(resolveNavTarget({ type: 'folder', name: 'blog' }, root)).toBe(root[1])
  })

  it('finds a root data file by its file name', () => {
    expect(resolveNavTarget({ type: 'file', name: 'settings.yml' }, root)).toBe(root[2])
  })

  it('does not mix up folders and files', () => {
    expect(resolveNavTarget({ type: 'file', name: 'blog' }, root)).toBeNull()
    expect(resolveNavTarget({ type: 'folder', name: 'settings.yml' }, root)).toBeNull()
  })

  it('returns "media" for the media action and null for unknown targets', () => {
    expect(resolveNavTarget({ type: 'media' }, root)).toBe('media')
    expect(resolveNavTarget({ type: 'folder', name: 'missing' }, root)).toBeNull()
  })
})

describe('firstNavAction', () => {
  it('returns the first action in nav order, children included', () => {
    expect(firstNavAction([
      { label: 'Content', items: [{ label: 'Group', children: [{ label: 'Pages', action: { type: 'folder', name: 'pages' } }] }] },
      { label: 'Tools', items: [{ label: 'Media', action: { type: 'media' } }] },
    ])).toEqual({ type: 'folder', name: 'pages' })
  })

  it('returns null without any action', () => {
    expect(firstNavAction([])).toBeNull()
    expect(firstNavAction([{ label: 'Empty', items: [{ label: 'No action' }] }])).toBeNull()
  })
})
