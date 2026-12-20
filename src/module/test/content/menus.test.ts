import { describe, expect, it } from 'vitest'
import { resolveMenu } from '../../src/runtime/content/shared/menus'

const pages = new Map([
  ['p_aaaaaaaaaa', { title: 'Portfolio', path: '/portfolio' }],
  ['p_bbbbbbbbbb', { title: 'Diensten', path: '/diensten' }],
  ['p_cccccccccc', { title: 'Web', path: '/diensten/web' }],
])

describe('resolveMenu', () => {
  it('page items get the page title and path, own text wins', () => {
    expect(resolveMenu([
      { id: '1', entry: 'p_aaaaaaaaaa', title: 'Ons werk' },
      { id: '2', entry: 'p_bbbbbbbbbb', children: [{ id: '3', entry: 'p_cccccccccc' }] },
    ], pages)).toEqual([
      { label: 'Ons werk', to: '/portfolio', newTab: false, children: [] },
      { label: 'Diensten', to: '/diensten', newTab: false, children: [{ label: 'Web', to: '/diensten/web', newTab: false, children: [] }] },
    ])
  })

  it('link items keep their URL and new tab', () => {
    expect(resolveMenu([{ id: '1', url: 'https://linkedin.com/x', title: 'LinkedIn', new_tab: true }], pages)).toEqual([
      { label: 'LinkedIn', to: 'https://linkedin.com/x', newTab: true, children: [] },
    ])
  })

  it('skips items whose page is gone, and broken entries', () => {
    expect(resolveMenu([
      { id: '1', entry: 'p_zzzzzzzzzz', children: [{ id: '2', entry: 'p_aaaaaaaaaa' }] },
      { id: '3' },
      'junk',
      { id: '4', url: '/contact' },
    ], pages)).toEqual([{ label: '/contact', to: '/contact', newTab: false, children: [] }])
    expect(resolveMenu(undefined, pages)).toEqual([])
  })
})
