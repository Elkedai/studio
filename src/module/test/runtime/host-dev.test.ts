import { describe, it, expect, vi, beforeEach } from 'vitest'

const useRuntimeConfig = vi.fn(() => ({ public: { studio: { dev: true, elkedai: { pageIds: true } } } }))
const sanitizeDocumentTree = vi.fn((document: unknown) => document)

vi.mock('#imports', () => ({ useRuntimeConfig }))
vi.mock('#content/preview', () => ({ collections: {} }))
vi.mock('perfect-debounce', () => ({ debounce: (fn: unknown) => fn }))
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
})
