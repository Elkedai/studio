import type { DatabaseItem, DraftItem, TreeItem } from '../types'
import type { PageTreeStudio } from '../utils/page-tree-view'
import { useStudio } from './useStudio'
import type { useDraftDocuments } from './useDraftDocuments'

/**
 * What the page tree needs from Studio: the content tree, draft operations and the preview database.
 * Same steps as Studio's own actions, plus care for stale draft entries (see rename).
 */
export function usePageTreeStudio(): PageTreeStudio {
  const { host, documentTree } = useStudio()
  const draft = documentTree.draft as ReturnType<typeof useDraftDocuments>
  const entries = () => draft.list.value as DraftItem<DatabaseItem>[]
  const setEntries = (list: DraftItem<DatabaseItem>[]) => {
    draft.list.value = list
  }
  const isDev = () => !!host.meta.dev

  return {
    root: () => documentTree.root.value as TreeItem[],
    async rename(list) {
      for (const { fsPath, newFsPath } of list) {
        // A draft entry can outlive its file: in production a renamed-away path keeps a "deleted" entry until
        // publish, in dev removed entries are never dropped. create() then throws "Draft file already exists",
        // so moving a page back before publishing would fail. The caller guarantees the target file does not
        // exist, so any entry there is stale: drop it and keep its original, so publishing treats the file as
        // changed in place instead of deleted and created again.
        // An editor save may still be running (not awaited): wait for it, then move its latest content. In dev the
        // database only sees the write later (file watcher), so the entry's document is the one to copy.
        await draft.flush(fsPath)
        const latest = entries().find(entry => entry.fsPath === fsPath)?.modified
        const stale = entries().find(entry => entry.fsPath === newFsPath)
        if (stale) setEntries(entries().filter(entry => entry !== stale))
        // Dev: the file watcher reports the deleted old path as an "update" while rename() is still running; the
        // handler then finds the old entry without a document ("Unconsistent state"), so drop the old entry first
        // (its latest document is passed along). In production the entry records the deletion for publishing.
        if (isDev()) setEntries(entries().filter(entry => entry.fsPath !== fsPath))
        try {
          await draft.rename([{ fsPath, newFsPath, document: latest }])
        }
        catch (cause) {
          // Put the stale entry back: it may record a deletion that must still be published.
          if (stale && !entries().some(entry => entry.fsPath === newFsPath)) setEntries([...entries(), stale])
          throw cause
        }
        // Dev: no entry for the new path either (nothing to publish; a leftover entry trips the watcher later).
        if (isDev()) {
          setEntries(entries().filter(entry => entry.fsPath !== newFsPath))
          continue
        }
        if (stale?.original) {
          const created = entries().find(entry => entry.fsPath === newFsPath)
          if (created?.modified) {
            created.original = stale.original
            await draft.update(newFsPath, created.modified) // recomputes the status and persists the entry
          }
        }
      }
    },
    open: fsPath => documentTree.selectItemByFsPath(fsPath),
    getData: async fsPath => host.document.db.get(fsPath).catch(() => undefined) as Promise<Record<string, unknown> | undefined>,
    async remove(fsPaths) {
      // Dev: drop the entries first, or the file watcher throws "Unconsistent state" (see rename).
      if (isDev()) setEntries(entries().filter(entry => !fsPaths.includes(entry.fsPath)))
      await draft.remove(fsPaths)
    },
    async createFile(fsPath, content) {
      if (await host.document.db.get(fsPath)) throw new Error(`${fsPath} bestaat al.`)
      // A leftover entry for a removed file at this path would make create() throw "Draft file already exists".
      setEntries(entries().filter(entry => entry.fsPath !== fsPath || entry.modified))
      // Same steps as Studio's duplicate(): database document first, then a draft for it.
      const document = await host.document.db.create(fsPath, content)
      await draft.create(fsPath, document)
      if (isDev()) setEntries(entries().filter(entry => entry.fsPath !== fsPath))
    },
    async updateData(fsPath, change) {
      const original = await host.document.db.get(fsPath)
      if (!original) throw new Error(`${fsPath} niet gevonden.`)
      // Same order as Studio's editor: draft of the original first, then update it (in dev this writes the file).
      if (!entries().some(entry => entry.fsPath === fsPath)) await draft.create(fsPath, original, original)
      await draft.update(fsPath, change({ ...original }) as DatabaseItem)
    },
  }
}
