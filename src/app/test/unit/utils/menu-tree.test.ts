import { describe, it, expect } from 'vitest'
import {
  addItems, dropTarget, itemLabel, keyboardTarget, moveItem, normalizeMenu, removeItem, updateItem,
  type MenuItem,
} from '../../../src/utils/menu-tree'

// Elkedai fork: site menus as Statamic navigation trees (pages/menu.vue).
const tree = (): MenuItem[] => [
  { id: 'a', entry: 'p_aaaaaaaaaa' },
  { id: 'b', entry: 'p_bbbbbbbbbb', children: [{ id: 'b1', url: 'https://x.nl', title: 'X' }, { id: 'b2', entry: 'p_cccccccccc' }] },
  { id: 'c', url: '/contact', title: 'Contact' },
]
const ids = (items: MenuItem[]): unknown => items.map(i => i.children?.length ? { [i.id]: ids(i.children) } : i.id)

describe('normalizeMenu', () => {
  it('keeps page and link items, assigns missing ids, drops broken entries and empty children', () => {
    let n = 0
    const result = normalizeMenu([
      { entry: 'p_aaaaaaaaaa', children: [] },
      { id: 'l', url: 'https://x.nl', title: ' X ', new_tab: true },
      { title: 'no target' },
      'junk',
      { id: 'n', entry: 'p_bbbbbbbbbb', children: [{ url: '/a', title: 'A' }] },
    ], () => `id${++n}`)
    expect(result).toEqual([
      { id: 'id1', entry: 'p_aaaaaaaaaa' },
      { id: 'l', url: 'https://x.nl', title: 'X', new_tab: true },
      { id: 'n', entry: 'p_bbbbbbbbbb', children: [{ id: 'id2', url: '/a', title: 'A' }] },
    ])
  })

  it('is an empty menu for anything that is not a list', () => {
    expect(normalizeMenu(undefined)).toEqual([])
    expect(normalizeMenu({ tree: [] })).toEqual([])
  })

  it('gives duplicate ids a new one', () => {
    let n = 0
    expect(normalizeMenu([{ id: 'x', url: '/a' }, { id: 'x', url: '/b' }], () => `new${++n}`).map(i => i.id)).toEqual(['x', 'new1'])
  })
})

describe('moveItem', () => {
  it('moves an item into another as its child', () => {
    expect(ids(moveItem(tree(), 'c', { parentId: 'a', index: 0 }, 2) as MenuItem[])).toEqual([{ a: ['c'] }, { b: ['b1', 'b2'] }])
  })

  it('moves a child out to the top level', () => {
    expect(ids(moveItem(tree(), 'b2', { parentId: null, index: 0 }, 2) as MenuItem[])).toEqual(['b2', 'a', { b: ['b1'] }, 'c'])
  })

  it('refuses a move deeper than the menu allows, with the reason', () => {
    expect(moveItem(tree(), 'b', { parentId: 'a', index: 0 }, 2)).toBe('Dit menu heeft maximaal 2 niveaus.')
    expect(moveItem(tree(), 'c', { parentId: 'a', index: 0 }, 1)).toBe('Dit menu heeft geen submenu\'s.')
  })

  it('refuses moving an item into itself or its own child', () => {
    expect(moveItem(tree(), 'b', { parentId: 'b1', index: 0 }, 3)).toBe('Een item kan niet in zichzelf.')
  })

  it('does not change the input tree', () => {
    const input = tree()
    moveItem(input, 'c', { parentId: 'a', index: 0 }, 2)
    expect(ids(input)).toEqual(['a', { b: ['b1', 'b2'] }, 'c'])
  })
})

describe('dropTarget', () => {
  it('before / after a sibling, counted without the moving item', () => {
    expect(dropTarget(tree(), 'a', 'c', 'before')).toEqual({ parentId: null, index: 1 })
    expect(dropTarget(tree(), 'c', 'a', 'after')).toEqual({ parentId: null, index: 1 })
    expect(dropTarget(tree(), 'a', 'b1', 'after')).toEqual({ parentId: 'b', index: 1 })
  })

  it('inside puts it last among the children', () => {
    expect(dropTarget(tree(), 'c', 'b', 'inside')).toEqual({ parentId: 'b', index: 2 })
  })

  it('is null on itself', () => {
    expect(dropTarget(tree(), 'a', 'a', 'after')).toBeNull()
  })
})

describe('keyboardTarget', () => {
  it('up and down swap with the neighbour, null at the ends', () => {
    expect(keyboardTarget(tree(), 'c', 'up')).toEqual({ parentId: null, index: 1 })
    expect(keyboardTarget(tree(), 'a', 'down')).toEqual({ parentId: null, index: 1 })
    expect(keyboardTarget(tree(), 'a', 'up')).toBeNull()
    expect(keyboardTarget(tree(), 'c', 'down')).toBeNull()
  })

  it('right nests under the item above (last child), left moves out after the parent', () => {
    expect(keyboardTarget(tree(), 'c', 'right')).toEqual({ parentId: 'b', index: 2 })
    expect(keyboardTarget(tree(), 'a', 'right')).toBeNull()
    expect(keyboardTarget(tree(), 'b1', 'left')).toEqual({ parentId: null, index: 2 })
    expect(keyboardTarget(tree(), 'a', 'left')).toBeNull()
  })
})

describe('add, remove, update', () => {
  it('adds at the end of the top level', () => {
    expect(ids(addItems(tree(), [{ id: 'n', url: '/n', title: 'N' }]))).toEqual(['a', { b: ['b1', 'b2'] }, 'c', 'n'])
  })

  it('removes an item with its children', () => {
    expect(ids(removeItem(tree(), 'b'))).toEqual(['a', 'c'])
    expect(ids(removeItem(tree(), 'b1'))).toEqual(['a', { b: ['b2'] }, 'c'])
  })

  it('updates text, link and new tab; an empty text falls back to the page title', () => {
    const updated = updateItem(tree(), 'b2', { title: '  ', new_tab: true })
    expect(updated[1].children![1]).toEqual({ id: 'b2', entry: 'p_cccccccccc', new_tab: true })
    expect(updateItem(tree(), 'a', { title: 'Werk' })[0]).toEqual({ id: 'a', entry: 'p_aaaaaaaaaa', title: 'Werk' })
  })

  it('switching a page item to a URL drops the page, and back', () => {
    expect(updateItem(tree(), 'a', { url: 'https://y.nl' })[0]).toEqual({ id: 'a', url: 'https://y.nl' })
    expect(updateItem(tree(), 'c', { entry: 'p_dddddddddd' })[2]).toEqual({ id: 'c', entry: 'p_dddddddddd', title: 'Contact' })
  })
})

describe('itemLabel', () => {
  const pages = [{ pageId: 'p_aaaaaaaaaa', title: 'Ons werk', path: '/werk' }]
  it('uses the own text, else the page title, else the URL', () => {
    expect(itemLabel({ id: '1', entry: 'p_aaaaaaaaaa', title: 'Werk' }, pages)).toEqual({ label: 'Werk', missing: false })
    expect(itemLabel({ id: '1', entry: 'p_aaaaaaaaaa' }, pages)).toEqual({ label: 'Ons werk', missing: false })
    expect(itemLabel({ id: '1', url: 'https://x.nl' }, pages)).toEqual({ label: 'https://x.nl', missing: false })
  })

  it('flags a page that no longer exists', () => {
    expect(itemLabel({ id: '1', entry: 'p_zzzzzzzzzz' }, pages)).toEqual({ label: 'Pagina bestaat niet meer', missing: true })
  })
})
