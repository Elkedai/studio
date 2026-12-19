import { describe, it, expect } from 'vitest'
import { firstNavAction, resolveNavTarget, visibleNav } from '../../../src/utils/elkedai-nav'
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
    expect(resolveNavTarget({ type: 'users' }, root)).toBe('users')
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

describe('visibleNav', () => {
  const groups = [
    { label: 'Content', items: [{ label: 'Pagina\'s', action: { type: 'folder' as const, name: 'pages' } }] },
    {
      label: 'Tools',
      items: [
        { label: 'Formulieren', action: { type: 'folder' as const, name: 'forms' } },
        { label: 'Gebruikers', action: { type: 'users' as const }, roles: ['admin', 'superadmin'] },
      ],
    },
    { label: 'Beheer', items: [{ label: 'Gebruikers', action: { type: 'users' as const }, roles: ['admin'] }] },
  ]

  it('hides items for other roles and drops groups left empty', () => {
    expect(visibleNav(groups, 'editor').map(g => [g.label, g.items.map(i => i.label)])).toEqual([
      ['Content', ['Pagina\'s']],
      ['Tools', ['Formulieren']],
    ])
  })

  it('shows items for a matching role', () => {
    expect(visibleNav(groups, 'admin').flatMap(g => g.items.map(i => i.label))).toEqual(['Pagina\'s', 'Formulieren', 'Gebruikers', 'Gebruikers'])
  })

  it('hides role-bound items without a role (dev mode, other login)', () => {
    expect(visibleNav(groups, undefined).flatMap(g => g.items.map(i => i.label))).toEqual(['Pagina\'s', 'Formulieren'])
  })

  it('filters sub-items too and drops a parent without action left empty', () => {
    const nested = [{ label: 'G', items: [{ label: 'Parent', children: [{ label: 'Only admins', action: { type: 'users' as const }, roles: ['admin'] }] }] }]
    expect(visibleNav(nested, 'editor')).toEqual([])
  })
})
