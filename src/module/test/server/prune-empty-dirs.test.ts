import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createStorage, prefixStorage } from 'unstorage'
import fsDriver from 'unstorage/drivers/fs'
import { pruneEmptyParents, resolveFsBase } from '../../src/runtime/server/utils/prune-empty-dirs'

const exists = (p: string) => stat(p).then(() => true, () => false)

describe('pruneEmptyParents', () => {
  let root: string
  let base: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'prune-'))
    base = join(root, 'content')
    await mkdir(base)
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('removes nested empty parents up to, excluding, the base', async () => {
    await mkdir(join(base, 'pages/1.over-ons/1.team'), { recursive: true })
    await pruneEmptyParents(base, join(base, 'pages/1.over-ons/1.team/x.md'))
    expect(await exists(join(base, 'pages'))).toBe(false)
    expect(await exists(base)).toBe(true)
  })

  it('keeps a parent that still holds another file', async () => {
    await mkdir(join(base, 'pages/a/b'), { recursive: true })
    await writeFile(join(base, 'pages/a/keep.md'), 'x')
    await pruneEmptyParents(base, join(base, 'pages/a/b/x.md'))
    expect(await exists(join(base, 'pages/a/b'))).toBe(false)
    expect(await exists(join(base, 'pages/a'))).toBe(true)
  })

  it('never removes the base itself', async () => {
    await pruneEmptyParents(base, join(base, 'x.md'))
    expect(await exists(base)).toBe(true)
  })

  it('does nothing for a path escaping the base', async () => {
    const outside = join(root, 'outside/deep')
    await mkdir(outside, { recursive: true })
    await pruneEmptyParents(base, join(base, '../outside/deep/x.md'))
    expect(await exists(outside)).toBe(true)
    expect(await exists(join(root, 'outside'))).toBe(true)
  })

  it('stops quietly when a parent is already gone', async () => {
    await expect(pruneEmptyParents(base, join(base, 'gone/x.md'))).resolves.toBeUndefined()
  })
})

describe('resolveFsBase', () => {
  it('resolves the fs base of a mount on the root storage', async () => {
    const tmp = await mkdtemp(join(tmpdir(), 'base-'))
    try {
      const root = createStorage()
      root.mount('nuxt_studio_content', fsDriver({ base: tmp }))
      expect(resolveFsBase(root, 'nuxt_studio_content')).toBe(tmp)
      // a prefixed storage does not prefix getMount: a bare key hits the root mount
      expect(prefixStorage(root, 'nuxt_studio_content').getMount('pages:a.md')).not.toBe(root.getMount('nuxt_studio_content:pages:a.md'))
    }
    finally {
      await rm(tmp, { recursive: true, force: true })
    }
  })

  it('returns undefined for a non-fs mount', () => {
    expect(resolveFsBase(createStorage(), 'nuxt_studio_content')).toBeUndefined()
  })
})
