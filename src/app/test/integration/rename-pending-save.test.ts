/**
 * Elkedai fork: an edit whose save is still running when the page is renamed must move along with the rename. In dev
 * mode the database only learns about a write later (file watcher), so the rename must take the latest draft content.
 * Own file: dev mode cannot be switched off again.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { DatabaseItem } from '../../src/types'
import { generateUniqueDocumentFsPath } from '../utils'
import { mockHost, mockGit, routeState, cleanAndSetupContext } from '../utils/context'

describe('rename waits for a pending save', () => {
  let fsPath: string
  let context: Awaited<ReturnType<typeof cleanAndSetupContext>>

  beforeEach(async () => {
    routeState.name = 'content'
    fsPath = generateUniqueDocumentFsPath('document')
    context = await cleanAndSetupContext(mockHost, mockGit)
    const { useStudioState } = await import('../../src/composables/useStudioState')
    useStudioState().enableDevMode()
  })

  it('page tree rename copies an edit whose update is still in progress', async () => {
    const db = mockHost.document.db
    const realUpsert = db.upsert
    // Dev: the write takes a while and the database is not updated by it (the file watcher does that later).
    db.upsert = vi.fn(() => new Promise<void>(resolve => setTimeout(resolve, 50)))
    const realDev = mockHost.meta.dev
    mockHost.meta.dev = true
    try {
      await db.create(fsPath, 'Test content')
      await context.activeTree.value.draft.load()
      await context.activeTree.value.selectItemByFsPath(fsPath)
      const original = { ...context.activeTree.value.draft.list.value[0].modified! } as DatabaseItem

      vi.doMock('../../src/composables/useStudio', () => ({
        useStudio: () => ({ host: mockHost, documentTree: context.activeTree.value }),
      }))
      const { usePageTreeStudio } = await import('../../src/composables/usePageTreeStudio')

      // Editor save, not awaited (ContentEditor does not await it either).
      void context.activeTree.value.draft.update(fsPath, {
        ...original,
        body: { type: 'minimark', value: [['p', {}, 'Edited before rename']] },
      } as unknown as DatabaseItem)

      const newFsPath = generateUniqueDocumentFsPath('document-renamed')
      vi.mocked(db.create).mockClear()
      await usePageTreeStudio().rename([{ fsPath, newFsPath }])

      const call = vi.mocked(db.create).mock.calls.find(([path]) => path === newFsPath)
      expect(call?.[1]).toContain('Edited before rename')
    }
    finally {
      db.upsert = realUpsert
      mockHost.meta.dev = realDev
      vi.doUnmock('../../src/composables/useStudio')
    }
  })
})
