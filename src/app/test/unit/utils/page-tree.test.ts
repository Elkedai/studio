/**
 * Unit tests for the page tree move planner (utils/page-tree.ts).
 */
import { describe, test } from 'vitest'
import assert from 'node:assert/strict'
import { buildPageTree, canMove, dropTarget, findProblems, filterTree, keyboardTarget, mergeRedirects, newPage, planDelete, planMove, planRenameSlug, slugify, titleFromSlug } from '../../../src/utils/page-tree'

const LOCKED = ['index', 'blog']

const BASE_FILES = [
  { fsPath: 'pages/index.md', title: 'Home' },
  { fsPath: 'pages/1.over-ons/index.md', title: 'Over ons' },
  { fsPath: 'pages/1.over-ons/1.team.md', title: 'Ons team' },
  { fsPath: 'pages/2.blog.md', title: 'Blog' },
  { fsPath: 'pages/3.contact.md', title: 'Contact' },
]

const tree = (extra = []) => buildPageTree([...BASE_FILES, ...extra], LOCKED)

/** Applies renames one by one like Studio does; fails when a rename would overwrite or miss a file. */
function applyRenames(paths, renames) {
  const set = new Set(paths)
  for (const { fsPath, newFsPath } of renames) {
    assert.ok(set.has(fsPath), `rename source missing: ${fsPath}`)
    assert.ok(!set.has(newFsPath), `rename overwrites existing file: ${newFsPath}`)
    set.delete(fsPath)
    set.add(newFsPath)
  }
  return [...set].sort()
}

const paths = (extra = []) => [...BASE_FILES, ...extra].map(f => f.fsPath)

function plan(t, id, target) {
  const result = planMove(t, id, target)
  assert.equal(result.ok, true, result.reason)
  return result
}

describe('buildPageTree', () => {
  test('orders Home first then by prefix', () => {
    const t = tree()
    assert.deepEqual(t.map(n => n.title), ['Home', 'Over ons', 'Blog', 'Contact'])
    assert.equal(t[0].route, '/')
    assert.equal(t[1].route, '/over-ons')
    assert.deepEqual(t[1].children.map(n => n.route), ['/over-ons/team'])
    assert.equal(t[2].locked, true)
    assert.equal(t[3].locked, false)
  })

  test('nests children regardless of file order', () => {
    // Studio lists files alphabetically: 1.team.md comes before index.md in the same folder.
    const t = buildPageTree([...BASE_FILES].reverse(), LOCKED)
    assert.deepEqual(t.map(n => n.title), ['Home', 'Over ons', 'Blog', 'Contact'])
    assert.deepEqual(t[1].children.map(n => n.title), ['Ons team'])
  })

  test('falls back to slug title', () => {
    const t = tree([{ fsPath: 'pages/4.veel-gestelde-vragen.md' }])
    assert.equal(t.at(-1).title, 'Veel gestelde vragen')
  })
})

describe('canMove', () => {
  test('rejects Home, under Home, under locked, into own subtree, Blog nested', () => {
    const t = tree()
    assert.equal(typeof canMove(t, '/', { parentId: null, index: 1 }), 'string')
    assert.equal(typeof canMove(t, '/contact', { parentId: '/', index: 0 }), 'string')
    assert.equal(typeof canMove(t, '/contact', { parentId: '/blog', index: 0 }), 'string')
    assert.equal(typeof canMove(t, '/over-ons', { parentId: '/over-ons/team', index: 0 }), 'string')
    assert.equal(typeof canMove(t, '/blog', { parentId: '/contact', index: 0 }), 'string')
    assert.equal(canMove(t, '/contact', { parentId: '/over-ons', index: 0 }), null)
    assert.equal(canMove(t, '/blog', { parentId: null, index: 0 }), null)
  })

  test('rejects a move that would duplicate a URL', () => {
    const t = tree([{ fsPath: 'pages/4.team.md', title: 'Team' }])
    assert.equal(typeof canMove(t, '/team', { parentId: '/over-ons', index: 0 }), 'string')
    assert.equal(typeof canMove(t, '/over-ons/team', { parentId: null, index: 0 }), 'string')
  })

  test('rejects an index outside the target list', () => {
    const t = tree()
    assert.equal(typeof canMove(t, '/contact', { parentId: null, index: 5 }), 'string')
    assert.equal(typeof canMove(t, '/contact', { parentId: null, index: -1 }), 'string')
  })
})

describe('planMove', () => {
  test('reorder at top level', () => {
    const result = plan(tree(), '/contact', { parentId: null, index: 0 })
    assert.deepEqual(applyRenames(paths(), result.renames), [
      'pages/1.contact.md',
      'pages/2.over-ons/1.team.md',
      'pages/2.over-ons/index.md',
      'pages/3.blog.md',
      'pages/index.md',
    ])
    assert.deepEqual(result.redirects, [])
  })

  test('nest leaf under leaf converts to folder', () => {
    const extra = [{ fsPath: 'pages/4.vacatures.md', title: 'Vacatures' }]
    const result = plan(tree(extra), '/vacatures', { parentId: '/contact', index: 0 })
    assert.deepEqual(applyRenames(paths(extra), result.renames), [
      'pages/1.over-ons/1.team.md',
      'pages/1.over-ons/index.md',
      'pages/2.blog.md',
      'pages/3.contact/1.vacatures.md',
      'pages/3.contact/index.md',
      'pages/index.md',
    ])
    assert.deepEqual(result.redirects, [{ from: '/vacatures', to: '/contact/vacatures' }])
  })

  test('moves folder with descendants', () => {
    const result = plan(tree(), '/over-ons', { parentId: null, index: 2 })
    const after = applyRenames(paths(), result.renames)
    assert.ok(after.includes('pages/3.over-ons/index.md'))
    assert.ok(after.includes('pages/3.over-ons/1.team.md'))
    assert.ok(after.includes('pages/1.blog.md'))
    assert.ok(after.includes('pages/2.contact.md'))
    assert.deepEqual(result.redirects, [])
  })

  test('last child out converts folder to leaf', () => {
    const result = plan(tree(), '/over-ons/team', { parentId: null, index: 0 })
    assert.deepEqual(applyRenames(paths(), result.renames), [
      'pages/1.team.md',
      'pages/2.over-ons.md',
      'pages/3.blog.md',
      'pages/4.contact.md',
      'pages/index.md',
    ])
    assert.deepEqual(result.redirects, [{ from: '/over-ons/team', to: '/team' }])
  })

  test('moving a parent redirects its descendants too', () => {
    const extra = [{ fsPath: 'pages/4.vacatures.md', title: 'Vacatures' }]
    const result = plan(tree(extra), '/over-ons', { parentId: '/vacatures', index: 0 })
    assert.deepEqual(result.redirects, [
      { from: '/over-ons', to: '/vacatures/over-ons' },
      { from: '/over-ons/team', to: '/vacatures/over-ons/team' },
    ])
  })

  test('renames never overwrite an existing file', () => {
    const result = plan(tree(), '/blog', { parentId: null, index: 2 })
    // applyRenames asserts that no step overwrites an existing file
    assert.deepEqual(applyRenames(paths(), result.renames), [
      'pages/1.over-ons/1.team.md',
      'pages/1.over-ons/index.md',
      'pages/2.contact.md',
      'pages/3.blog.md',
      'pages/index.md',
    ])
  })

  test('a no-op move returns no renames', () => {
    const result = plan(tree(), '/blog', { parentId: null, index: 1 })
    assert.deepEqual(result.renames, [])
    assert.deepEqual(result.redirects, [])
  })

  test('an invalid move is rejected with a reason', () => {
    const result = planMove(tree(), '/', { parentId: null, index: 1 })
    assert.equal(result.ok, false)
    assert.equal(typeof result.reason, 'string')
  })
})

describe('findProblems', () => {
  test('a well-formed tree has no problems', () => {
    assert.deepEqual(findProblems(BASE_FILES), [])
  })

  test('reports a page in a folder without index.md', () => {
    const problems = findProblems([...BASE_FILES, { fsPath: 'pages/diensten/a.md' }])
    assert.equal(problems.length, 1)
    assert.match(problems[0], /pages\/diensten\/a\.md/)
  })

  test('reports two pages with the same URL', () => {
    const problems = findProblems([...BASE_FILES, { fsPath: 'pages/contact.md' }])
    assert.equal(problems.length, 1)
    assert.match(problems[0], /\/contact/)
  })
})

describe('slugify', () => {
  test('lowercases, strips accents and joins words with dashes', () => {
    assert.equal(slugify('Onze Diensten & Prijzen!'), 'onze-diensten-prijzen')
    assert.equal(slugify('  Café Ölmühle  '), 'cafe-olmuhle')
    assert.equal(slugify('!!!'), '')
  })
})

describe('newPage', () => {
  test('goes last on the top level with the next prefix', () => {
    assert.deepEqual(newPage(tree(), 'Onze diensten'), { fsPath: 'pages/4.onze-diensten.md', route: '/onze-diensten' })
  })

  test('gets a unique URL when the slug is taken', () => {
    assert.deepEqual(newPage(tree(), 'Contact'), { fsPath: 'pages/4.contact-2.md', route: '/contact-2' })
  })

  test('refuses a title without letters or digits', () => {
    assert.equal(typeof newPage(tree(), '!!!'), 'string')
  })
})

describe('planRenameSlug', () => {
  test('renames a page and redirects its old URL', () => {
    assert.deepEqual(planRenameSlug(tree(), '/contact', 'Contacteer ons'), {
      ok: true,
      renames: [{ fsPath: 'pages/3.contact.md', newFsPath: 'pages/3.contacteer-ons.md' }],
      redirects: [{ from: '/contact', to: '/contacteer-ons' }],
    })
  })

  test('renames a folder page together with its children', () => {
    const plan = planRenameSlug(tree(), '/over-ons', 'about')
    assert.equal(plan.ok, true)
    assert.deepEqual(new Set(plan.renames.map(r => `${r.fsPath} > ${r.newFsPath}`)), new Set([
      'pages/1.over-ons/index.md > pages/1.about/index.md',
      'pages/1.over-ons/1.team.md > pages/1.about/1.team.md',
    ]))
    assert.deepEqual(new Set(plan.redirects.map(r => `${r.from} > ${r.to}`)), new Set(['/over-ons > /about', '/over-ons/team > /about/team']))
  })

  test('same slug changes nothing', () => {
    assert.deepEqual(planRenameSlug(tree(), '/contact', 'contact'), { ok: true, renames: [], redirects: [] })
  })

  test('refuses Home, locked pages, empty and taken slugs', () => {
    for (const [id, slug] of [['/', 'start'], ['/blog', 'nieuws'], ['/contact', '!!!'], ['/contact', 'Blog']]) {
      const plan = planRenameSlug(tree(), id, slug)
      assert.equal(plan.ok, false, `${id} → ${slug}`)
      assert.equal(typeof plan.reason, 'string')
    }
  })
})

describe('planDelete', () => {
  test('deletes a page with its children', () => {
    assert.deepEqual(planDelete(tree(), '/over-ons'), {
      ok: true,
      fsPaths: ['pages/1.over-ons/index.md', 'pages/1.over-ons/1.team.md'],
      routes: ['/over-ons', '/over-ons/team'],
    })
  })

  test('refuses Home and locked pages', () => {
    assert.equal(planDelete(tree(), '/').ok, false)
    assert.equal(planDelete(tree(), '/blog').ok, false)
  })
})

describe('filterTree', () => {
  test('matches title or URL and keeps ancestors visible', () => {
    assert.deepEqual(filterTree(tree(), 'TEAM'), new Set(['/over-ons', '/over-ons/team']))
    assert.deepEqual(filterTree(tree(), '/contact'), new Set(['/contact']))
  })

  test('empty query shows everything', () => {
    assert.equal(filterTree(tree(), '  '), null)
  })
})

describe('dropTarget', () => {
  test('before, after and inside a row', () => {
    const t = tree()
    assert.deepEqual(dropTarget(t, '/contact', '/over-ons', 'before'), { parentId: null, index: 0 })
    assert.deepEqual(dropTarget(t, '/contact', '/blog', 'after'), { parentId: null, index: 2 })
    assert.deepEqual(dropTarget(t, '/contact', '/over-ons', 'inside'), { parentId: '/over-ons', index: 1 })
    assert.deepEqual(dropTarget(t, '/contact', '/over-ons/team', 'after'), { parentId: '/over-ons', index: 1 })
  })

  test('after Home is the first top-level position, before Home is invalid', () => {
    const t = tree()
    assert.deepEqual(dropTarget(t, '/contact', '/', 'after'), { parentId: null, index: 0 })
    assert.equal(dropTarget(t, '/contact', '/', 'before'), null)
  })

  test('ignores the moved page itself when counting positions', () => {
    const t = tree()
    // Over ons, Blog, Contact → drop Over ons after Blog = index 1 among [Blog, Contact]
    assert.deepEqual(dropTarget(t, '/over-ons', '/blog', 'after'), { parentId: null, index: 1 })
  })
})

describe('keyboardTarget', () => {
  test('up and down move within siblings', () => {
    const t = tree()
    assert.deepEqual(keyboardTarget(t, '/contact', 'up'), { parentId: null, index: 1 })
    assert.deepEqual(keyboardTarget(t, '/over-ons', 'down'), { parentId: null, index: 1 })
    assert.equal(keyboardTarget(t, '/over-ons', 'up'), null) // already first after Home
    assert.equal(keyboardTarget(t, '/contact', 'down'), null) // already last
  })

  test('right indents under the previous sibling, left outdents after the parent', () => {
    const t = tree()
    assert.deepEqual(keyboardTarget(t, '/contact', 'right'), { parentId: '/blog', index: 0 }) // canMove rejects it later (locked)
    assert.deepEqual(keyboardTarget(t, '/blog', 'right'), { parentId: '/over-ons', index: 1 })
    assert.equal(keyboardTarget(t, '/over-ons', 'right'), null) // no previous sibling (Home does not count)
    assert.deepEqual(keyboardTarget(t, '/over-ons/team', 'left'), { parentId: null, index: 1 })
    assert.equal(keyboardTarget(t, '/contact', 'left'), null) // already top level
  })
})

describe('mergeRedirects', () => {
  test('collapses chains and drops live sources', () => {
    assert.deepEqual(
      mergeRedirects([{ from: '/a', to: '/b' }], [{ from: '/b', to: '/c' }], []),
      [{ from: '/a', to: '/c' }, { from: '/b', to: '/c' }],
    )
    assert.deepEqual(mergeRedirects([{ from: '/a', to: '/b' }], [], ['/a']), [])
    // moved back: /b → /c then /c → /b leaves only /c → /b
    assert.deepEqual(
      mergeRedirects([{ from: '/b', to: '/c' }], [{ from: '/c', to: '/b' }], ['/b']),
      [{ from: '/c', to: '/b' }],
    )
  })
})

describe('titleFromSlug', () => {
  test('turns a slug into a sentence-case title', () => {
    assert.equal(titleFromSlug('over-ons'), 'Over ons')
  })
})

describe('reserved slugs (e.g. the site\'s /cms login)', () => {
  const RESERVED = ['cms']

  test('a new page titled like a reserved slug gets a free URL instead', () => {
    assert.deepEqual(newPage(tree(), 'CMS', RESERVED), { fsPath: 'pages/4.cms-2.md', route: '/cms-2' })
  })

  test('renaming to a reserved slug on the top level is refused', () => {
    const result = planRenameSlug(tree(), '/contact', 'cms', RESERVED)
    assert.equal(result.ok, false)
    assert.equal(result.reason, 'Het adres "cms" is gereserveerd voor de website zelf.')
  })

  test('a reserved slug is fine below another page', () => {
    assert.equal(planRenameSlug(tree(), '/over-ons/team', 'cms', RESERVED).ok, true)
  })

  test('moving a page with a reserved slug to the top level is refused', () => {
    const t = tree([{ fsPath: 'pages/1.over-ons/2.cms.md', title: 'CMS' }])
    assert.equal(canMove(t, '/over-ons/cms', { parentId: null, index: 0 }, RESERVED), 'Het adres "cms" is gereserveerd voor de website zelf.')
    assert.equal(canMove(t, '/over-ons/cms', { parentId: '/contact', index: 0 }, RESERVED), null)
  })
})
