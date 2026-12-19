import { useStudioHost as useStudioHostBase } from './host'
import type { StudioUser, DatabaseItem, Repository } from 'nuxt-studio/app'
import { getCollectionByFilePath, generateIdFromFsPath, generateFsPathFromId, getCollectionById } from './utils/collection'
import { applyCollectionSchema, keptHiddenKeys, sanitizeDocumentTree } from './utils/document'
import { createStorage } from 'unstorage'
import httpDriver from 'unstorage/drivers/http'
import { useRuntimeConfig } from '#imports'
import { collections } from '#content/preview'
import { createPathDebouncedWriter } from './utils/dev-writer'
import { getCollectionSourceById } from './utils/source'

export function useStudioHost(user: StudioUser, repository: Repository) {
  const host = useStudioHostBase(user, repository)

  const studioConfig = useRuntimeConfig().public.studio
  if (!studioConfig.dev) {
    return host
  }

  // Elkedai fork: editor-hidden keys that must survive sanitizeDocumentTree (e.g. pageId)
  const sanitizeOptions = { keepKeys: keptHiddenKeys(studioConfig.elkedai) }

  // enable dev mode
  host.meta.dev = true

  const devStorage = createStorage({
    driver: httpDriver({ base: '/__nuxt_studio/dev/content' }),
  })

  host.app.requestRerender = () => {
    // no operation let hmr do the job
  }

  // Elkedai fork: one debounce per file (a shared one dropped earlier saves of other
  // files), no client timeout and no swallowed errors: a failed save rejects.
  const writer = createPathDebouncedWriter(async (fsPath: string, upsertedDocument: DatabaseItem) => {
    const collectionInfo = getCollectionByFilePath(fsPath, collections)
    if (!collectionInfo) {
      throw new Error(`Collection not found for fsPath: ${fsPath}`)
    }

    const id = generateIdFromFsPath(fsPath, collectionInfo)
    const document = applyCollectionSchema(id, collectionInfo, upsertedDocument)
    const sanitizedDocument = sanitizeDocumentTree(document, collectionInfo, sanitizeOptions)

    const content = await host.document.generate.contentFromDocument(sanitizedDocument)

    await $fetch('/__nuxt_studio/dev/content/' + fsPath, {
      method: 'PUT',
      body: content,
      headers: { 'content-type': 'text/plain' },
    })
  }, 100)

  host.document.db.upsert = (fsPath: string, upsertedDocument: DatabaseItem) => writer.write(fsPath, upsertedDocument)

  host.document.db.delete = async (fsPath: string) => {
    // A pending save must not recreate the file after it is deleted.
    await writer.discard(fsPath)
    await devStorage.removeItem(fsPath)
  }

  host.on.documentUpdate = (fn: (id: string, type: 'remove' | 'update') => void) => {
    // @ts-expect-error import.meta.hot is not defined in types
    import.meta.hot.on('nuxt-content:update', (data: { key: string, queries: string[] }) => {
      const collection = getCollectionById(data.key, collections)
      const source = getCollectionSourceById(data.key, collection.source)
      const fsPath = generateFsPathFromId(data.key, source!)

      const isRemoved = data.queries.length === 0 // In case of update there is one remove and one insert query
      fn(fsPath, isRemoved ? 'remove' : 'update')
    })
  }

  host.on.mediaUpdate = (fn: (id: string, type: 'remove' | 'update') => void) => {
    // @ts-expect-error import.meta.hot is not defined in types
    import.meta.hot.on('nuxt-studio:media:update', (data: { type: string, id: string }) => {
      fn(data.id, data.type as 'remove' | 'update')
    })
  }

  return host
}
