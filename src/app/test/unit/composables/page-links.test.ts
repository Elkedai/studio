import { describe, it, expect, vi, afterEach } from 'vitest'
import { effectScope, ref } from 'vue'
import type { EffectScope } from 'vue'

type Item = { fsPath: string, pageId: string, title: string, path: string }

const list = vi.fn<() => Promise<Item[]>>()

vi.mock('../../../src/composables/useStudio', () => ({
  useStudio: () => ({
    host: {
      document: { db: { list } },
      collection: { getByFsPath: () => ({ name: 'pages' }) },
    },
    documentTree: { draft: { list: ref([]) } },
  }),
}))

const { usePageLinks } = await import('../../../src/composables/usePageLinks')
const { useHooks } = await import('../../../src/composables/useHooks')

const page = (title: string): Item => ({ fsPath: `pages/${title}.md`, pageId: `p_${title.padEnd(10, '0')}`, title, path: `/${title}` })

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

let scope: EffectScope | undefined

function setup() {
  scope = effectScope()
  return scope.run(() => usePageLinks())!
}

afterEach(() => {
  scope?.stop()
  list.mockReset()
  vi.restoreAllMocks()
})

describe('usePageLinks', () => {
  it('an older refresh resolving late does not overwrite a newer one', async () => {
    const initial = deferred<Item[]>()
    const older = deferred<Item[]>()
    const newer = deferred<Item[]>()
    list.mockReturnValueOnce(initial.promise).mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)

    const { pages, refresh } = setup()
    const first = refresh()
    const second = refresh()
    newer.resolve([page('nieuw')])
    await second
    older.resolve([page('oud')])
    initial.resolve([page('start')])
    await first

    expect(pages.value.map(p => p.title)).toEqual(['nieuw'])
  })

  it('the draft hook does not wait for or fail on the page list', async () => {
    list.mockResolvedValueOnce([])
    setup()
    const failing = deferred<Item[]>()
    list.mockReturnValueOnce(failing.promise)
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})

    await expect(Promise.resolve(useHooks().callHook('studio:draft:document:updated', { caller: 'test' }))).resolves.toBeUndefined()
    failing.reject(new Error('db down'))
    await new Promise(resolve => setTimeout(resolve, 0))

    expect(logged).toHaveBeenCalledWith('[usePageLinks] could not list pages', expect.any(Error))
  })
})
