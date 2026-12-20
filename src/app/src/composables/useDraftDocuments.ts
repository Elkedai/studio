import type { DatabaseItem, DraftItem, StudioHost, RawFile } from '../types'
import { DraftStatus } from '../types/draft'
import type { useGitProvider } from './useGitProvider'
import { createSharedComposable } from './createSharedComposable'
import { useHooks } from './useHooks'
import { useStudioState } from './useStudioState'
import { joinURL } from 'ufo'
import { documentStorage as storage } from '../utils/storage'
import { getFileExtension } from '../utils/file'
import { useDraftBase } from './useDraftBase'
import { useAI } from './useAI'
import { freshPageIdForDuplicate } from '../utils/page-id'

export const useDraftDocuments = createSharedComposable((host: StudioHost, gitProvider: ReturnType<typeof useGitProvider>) => {
  const {
    isLoading,
    list,
    current,
    get,
    create,
    remove,
    revert,
    revertAll,
    selectByFsPath,
    unselect,
    load,
    getStatus,
  } = useDraftBase<DatabaseItem>('document', host, gitProvider, storage)

  const hooks = useHooks()
  const { devMode } = useStudioState()
  const ai = useAI(host)
  const hostDb = host.document.db
  const generateContentFromDocument = host.document.generate.contentFromDocument

  // Elkedai fork: files this session has written through `update` in dev mode (see isUnchangedInDev).
  const writtenInDev = new Set<string>()
  async function isUnchangedInDev(fsPath: string, item: DraftItem<DatabaseItem>): Promise<boolean> {
    if (!devMode.value || writtenInDev.has(fsPath) || !item.original || !item.modified) return false
    if (item.original.id !== item.modified.id) return false // created or renamed: no original on disk to keep
    const [original, modified] = await Promise.all([generateContentFromDocument(item.original), generateContentFromDocument(item.modified)])
    return original === modified
  }

  // Elkedai fork: updates still running per file (the editor does not await them), see flush.
  const pendingUpdates = new Map<string, Set<Promise<unknown>>>()

  function update(fsPath: string, document: DatabaseItem): Promise<DraftItem<DatabaseItem>> {
    const run = applyUpdate(fsPath, document)
    const running = pendingUpdates.get(fsPath) ?? new Set<Promise<unknown>>()
    running.add(run)
    pendingUpdates.set(fsPath, running)
    run.catch(() => {}).finally(() => {
      running.delete(run)
      if (!running.size && pendingUpdates.get(fsPath) === running) pendingUpdates.delete(fsPath)
    })
    return run
  }

  /**
   * Elkedai fork: wait until every update of `fsPath` started so far has finished (the draft holds the latest
   * document and its save ran), so e.g. a rename copies the latest content. A failed save is not rethrown here:
   * its own caller reports it.
   */
  async function flush(fsPath: string): Promise<void> {
    let running = pendingUpdates.get(fsPath)
    while (running?.size) {
      await Promise.allSettled([...running])
      running = pendingUpdates.get(fsPath)
    }
  }

  async function applyUpdate(fsPath: string, document: DatabaseItem): Promise<DraftItem<DatabaseItem>> {
    const existingItem = list.value.find(item => item.fsPath === fsPath) as DraftItem<DatabaseItem>
    if (!existingItem) {
      throw new Error(`Draft file not found for document fsPath: ${fsPath}`)
    }

    const oldStatus = existingItem.status
    existingItem.status = await getStatus(document, existingItem.original as DatabaseItem, { formattingApplied: existingItem.formattingApplied })
    existingItem.modified = document

    await storage.setItem(fsPath, existingItem)

    list.value = list.value.map(item => item.fsPath === fsPath ? existingItem : item)

    // Upsert document in database. Elkedai fork: in dev mode an upsert writes the file, and TipTap emits an update on
    // mount, so merely opening a page rewrote it in comark's canonical form (keys reordered, nested blocks indented).
    // Skip while nothing was written for this file yet and the document renders the same as the original.
    if (!await isUnchangedInDev(fsPath, existingItem)) {
      writtenInDev.add(fsPath)
      await hostDb.upsert(fsPath, existingItem.modified)
    }

    // Trigger hook to warn that draft list has changed
    if (existingItem.status !== oldStatus) {
      const isAIUpdate = ai.enabled ? existingItem.fsPath.startsWith(ai.contextFolder) : false

      const hookName = isAIUpdate ? 'studio:draft:ai:updated' : 'studio:draft:document:updated'
      await hooks.callHook(hookName, { caller: 'useDraftDocuments.update' })
    }
    else {
      // Rerender host app
      host.app.requestRerender()
    }

    return existingItem
  }

  // Elkedai fork: `document` is the content to move; default the draft's modified document, else the database item.
  async function rename(items: { fsPath: string, newFsPath: string, document?: DatabaseItem }[]) {
    for (const item of items) {
      const { fsPath, newFsPath } = item

      const existingDraftToRename = list.value.find(draftItem => draftItem.fsPath === fsPath) as DraftItem<DatabaseItem>
      const dbItemToRename = await hostDb.get(fsPath)
      if (!dbItemToRename) {
        throw new Error(`Database item not found for document fsPath: ${fsPath}`)
      }

      const modifiedDbItem = item.document || existingDraftToRename?.modified || dbItemToRename
      let originalDbItem: DatabaseItem | undefined = dbItemToRename
      if (existingDraftToRename) {
        originalDbItem = existingDraftToRename.original
      }

      const content = await generateContentFromDocument(modifiedDbItem)

      // Elkedai fork: write the new file before removing the old one, so a failed
      // write leaves the page where it was instead of losing it.
      const newDbItem = await hostDb.create(newFsPath, content!)

      await remove([fsPath], { rerender: false })

      await create(newFsPath, newDbItem, originalDbItem, { rerender: false })
    }

    await hooks.callHook('studio:draft:document:updated', { caller: 'useDraftDocuments.rename' })
  }

  async function duplicate(fsPath: string): Promise<DraftItem<DatabaseItem>> {
    let currentDbItem = await hostDb.get(fsPath)
    if (!currentDbItem) {
      throw new Error(`Database item not found for document fsPath: ${fsPath}`)
    }

    const currentDraftItem = list.value.find(item => item.fsPath === fsPath)
    if (currentDraftItem) {
      currentDbItem = currentDraftItem.modified as DatabaseItem
    }

    const currentFsPath = currentDraftItem?.fsPath || fsPath
    const sourceContent = await generateContentFromDocument(currentDbItem) || ''
    // Elkedai fork: a duplicate never shares its source's pageId.
    const currentContent = host.meta.elkedai?.pageIds ? freshPageIdForDuplicate(sourceContent) : sourceContent
    const currentName = currentFsPath.split('/').pop()!
    const currentExtension = getFileExtension(currentName)
    const currentNameWithoutExtension = currentName.split('.').slice(0, -1).join('.')

    const newFsPath = `${currentFsPath.split('/').slice(0, -1).join('/')}/${currentNameWithoutExtension}-copy.${currentExtension}`

    const newDbItem = await hostDb.create(newFsPath, currentContent)

    return await create(newFsPath, newDbItem)
  }

  /**
   * Mark a draft as "user explicitly accepted comark's canonical formatting."
   * Flips the status to `Updated` so the canonical render flows through the
   * normal review → publish path even when `modified` and `original` are
   * semantically equal. Called from the ComarkFormattingBanner's "Apply" action.
   *
   * `revert(fsPath)` clears the flag and the draft returns to Pristine.
   */
  async function applyFormatting(fsPath: string): Promise<DraftItem<DatabaseItem> | undefined> {
    const existingItem = list.value.find(item => item.fsPath === fsPath) as DraftItem<DatabaseItem> | undefined
    if (!existingItem) return undefined

    existingItem.formattingApplied = true
    existingItem.status = await getStatus(
      existingItem.modified as DatabaseItem,
      existingItem.original as DatabaseItem,
      { formattingApplied: true },
    )
    await storage.setItem(fsPath, existingItem)
    list.value = list.value.map(item => item.fsPath === fsPath ? existingItem : item)

    await hooks.callHook('studio:draft:document:updated', { caller: 'useDraftDocuments.applyFormatting' })
    return existingItem
  }

  async function listAsRawFiles(): Promise<RawFile[]> {
    const files = [] as RawFile[]
    for (const draftItem of list.value) {
      if (draftItem.status === DraftStatus.Deleted) {
        files.push({ path: joinURL('content', draftItem.fsPath), content: null, status: draftItem.status, encoding: 'utf-8' })
        continue
      }

      const content = await generateContentFromDocument(draftItem.modified as DatabaseItem)
      files.push({
        path: joinURL('content', draftItem.fsPath),
        content: content!,
        status: draftItem.status,
        encoding: 'utf-8',
      })
    }

    return files
  }

  return {
    isLoading,
    list,
    current,
    get,
    create,
    update,
    flush,
    applyFormatting,
    remove,
    revert,
    revertAll,
    rename,
    duplicate,
    listAsRawFiles,
    load,
    selectByFsPath,
    unselect,
    getStatus,
  }
})
