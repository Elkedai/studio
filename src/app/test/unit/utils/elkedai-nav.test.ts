import { describe, it, expect } from 'vitest'
import { findNavSection, firstNavAction, openNavSection, resolveNavTarget, visibleNav } from '../../../src/utils/elkedai-nav'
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
    expect(resolveNavTarget({ type: 'account' }, root)).toBe('account')
    expect(resolveNavTarget({ type: 'activity' }, root)).toBe('activity')
    expect(resolveNavTarget({ type: 'menu', name: 'main' }, root)).toBe('menu')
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

describe('openNavSection', () => {
  const pages = { type: 'folder' as const, name: 'collections/pages/nl' }
  const faq = { type: 'folder' as const, name: 'taxonomies/faq/nl' }
  const media = { type: 'media' as const }
  const groups = [{
    label: 'Content',
    items: [
      { label: 'Collecties', children: [{ label: 'Pagina\'s', action: pages }] },
      { label: 'Taxonomieën', children: [{ label: 'FAQ', action: faq }] },
      { label: 'Media', action: media },
    ],
  }]
  const activeIs = (action: unknown) => (candidate: unknown) => candidate === action

  it('opens the section whose sub-item is active', () => {
    expect(openNavSection(groups, activeIs(faq))).toBe('Taxonomieën')
  })

  it('opens the section whose overview is shown, even without an active sub-item', () => {
    expect(openNavSection(groups, () => false, 'Collecties')).toBe('Collecties')
  })

  it('opens nothing for an active item without sub-items or when nothing is active', () => {
    expect(openNavSection(groups, activeIs(media))).toBeNull()
    expect(openNavSection(groups, () => false)).toBeNull()
  })

  it('ignores an overview label that is not a section', () => {
    expect(openNavSection(groups, () => false, 'Media')).toBeNull()
  })
})

describe('findNavSection', () => {
  const groups = [{ label: 'Content', items: [{ label: 'Globals', children: [{ label: 'Instellingen', action: { type: 'file' as const, name: 'settings.yml' } }] }] }]

  it('returns the section item by label, or null', () => {
    expect(findNavSection(groups, 'Globals')?.children?.map(c => c.label)).toEqual(['Instellingen'])
    expect(findNavSection(groups, 'Onbekend')).toBeNull()
  })
})
