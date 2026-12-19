import { describe, it, expect, vi, beforeEach } from 'vitest'

const useRuntimeConfig = vi.fn(() => ({ public: { studio: { dev: true, elkedai: { pageIds: true } } } }))
const sanitizeDocumentTree = vi.fn((document: unknown) => document)

vi.mock('#imports', () => ({ useRuntimeConfig }))
vi.mock('#content/preview', () => ({ collections: {} }))
const removeItem = vi.fn(async () => {})
vi.mock('unstorage', () => ({ createStorage: () => ({ removeItem }) }))
vi.mock('unstorage/drivers/http', () => ({ default: () => ({}) }))
vi.mock('../../src/runtime/host', () => ({
  useStudioHost: () => ({
    meta: {},
    app: {},
    on: {},
    document: { db: {}, generate: { contentFromDocument: async () => 'content' } },
  }),
}))
vi.mock('../../src/runtime/utils/collection', () => ({
  getCollectionByFilePath: () => ({ name: 'pages' }),
  generateIdFromFsPath: () => 'pages/a.md',
  generateFsPathFromId: () => 'pages/a.md',
  getCollectionById: () => ({}),
}))
vi.mock('../../src/runtime/utils/document', () => ({
  applyCollectionSchema: (_id: string, _c: unknown, document: unknown) => document,
  keptHiddenKeys: (elkedai?: { pageIds?: boolean }) => (elkedai?.pageIds ? ['pageId'] : []),
  sanitizeDocumentTree,
}))

describe('host.dev upsert', () => {
  beforeEach(() => {
    vi.stubGlobal('$fetch', vi.fn(async () => undefined))
  })

  it('reads the runtime config once at setup, not on every save', async () => {
    const { useStudioHost } = await import('../../src/runtime/host.dev')
    const host = useStudioHost({} as never, {} as never)
    const callsAfterSetup = useRuntimeConfig.mock.calls.length

    await host.document.db.upsert('pages/a.md', { id: 'pages/a.md' } as never)
    await host.document.db.upsert('pages/a.md', { id: 'pages/a.md' } as never)

    expect(useRuntimeConfig.mock.calls.length).toBe(callsAfterSetup)
    expect(sanitizeDocumentTree).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), { keepKeys: ['pageId'] })
  })

  it('rejects the save when the PUT fails, instead of swallowing it', async () => {
    vi.stubGlobal('$fetch', vi.fn(async () => {
      throw new Error('PUT failed')
    }))
    const { useStudioHost } = await import('../../src/runtime/host.dev')
    const host = useStudioHost({} as never, {} as never)

    await expect(host.document.db.upsert('pages/a.md', { id: 'pages/a.md' } as never)).rejects.toThrow('PUT failed')
  })

  it('waits for the PUT to finish instead of aborting it after a timeout', async () => {
    const { useStudioHost } = await import('../../src/runtime/host.dev')
    const host = useStudioHost({} as never, {} as never)

    await host.document.db.upsert('pages/a.md', { id: 'pages/a.md' } as never)

    const options = (globalThis.$fetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![1]
    expect(options).not.toHaveProperty('timeout')
  })

  it('writes two different pages saved at the same time', async () => {
    const { useStudioHost } = await import('../../src/runtime/host.dev')
    const host = useStudioHost({} as never, {} as never)

    await Promise.all([
      host.document.db.upsert('pages/a.md', { id: 'pages/a.md' } as never),
      host.document.db.upsert('pages/b.md', { id: 'pages/b.md' } as never),
    ])

    const urls = (globalThis.$fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.map(call => call[0])
    expect(urls).toEqual(expect.arrayContaining(['/__nuxt_studio/dev/content/pages/a.md', '/__nuxt_studio/dev/content/pages/b.md']))
  })

  it('a delete cancels a pending save of the same file, so it cannot come back', async () => {
    const { useStudioHost } = await import('../../src/runtime/host.dev')
    const host = useStudioHost({} as never, {} as never)

    const saved = host.document.db.upsert('pages/a.md', { id: 'pages/a.md' } as never)
    await host.document.db.delete('pages/a.md')
    await saved

    expect(globalThis.$fetch).not.toHaveBeenCalled()
    expect(removeItem).toHaveBeenCalledWith('pages/a.md')
  })
})
