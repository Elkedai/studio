/**
 * Elkedai fork: in dev mode an upsert writes the file, and TipTap emits an update on mount. Opening a page must not
 * rewrite it; real edits (and undoing them) must. Own file: dev mode cannot be switched off again.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { DatabaseItem } from '../../src/types'
import { generateUniqueDocumentFsPath } from '../utils'
import { mockHost, mockGit, routeState, cleanAndSetupContext } from '../utils/context'

describe('dev mode drafts', () => {
  let fsPath: string
  let context: Awaited<ReturnType<typeof cleanAndSetupContext>>

  beforeEach(async () => {
    routeState.name = 'content'
    fsPath = generateUniqueDocumentFsPath('document')
    context = await cleanAndSetupContext(mockHost, mockGit)
    // After cleanAndSetupContext's resetModules: the same module instance the draft composables use.
    const { useStudioState } = await import('../../src/composables/useStudioState')
    useStudioState().enableDevMode()
  })

  it('Select > Update without a change does not write; edits (and undoing them) do', async () => {
    const db = mockHost.document.db
    const realUpsert = db.upsert
    const upsert = vi.fn(realUpsert)
    try {
      await db.create(fsPath, 'Test content')
      await context.activeTree.value.draft.load()
      await context.activeTree.value.selectItemByFsPath(fsPath)
      db.upsert = upsert
      const original = { ...context.activeTree.value.draft.list.value[0].modified! } as DatabaseItem

      await context.activeTree.value.draft.update(fsPath, { ...original })
      expect(upsert).not.toHaveBeenCalled()

      await context.activeTree.value.draft.update(fsPath, {
        ...original,
        body: { type: 'minimark', value: [['p', {}, 'Updated content']] },
      } as unknown as DatabaseItem)
      expect(upsert).toHaveBeenCalledTimes(1)

      // Back to the original text: the edit is on disk, so this is written too.
      await context.activeTree.value.draft.update(fsPath, { ...original })
      expect(upsert).toHaveBeenCalledTimes(2)
    }
    finally {
      db.upsert = realUpsert
    }
  })
})
