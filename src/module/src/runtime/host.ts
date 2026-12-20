import { ref } from 'vue'
import { ensure } from './utils/ensure'
import type { CollectionInfo, CollectionItemBase, CollectionSource, DatabaseAdapter } from '@nuxt/content'
import type { ContentDatabaseAdapter } from '../types/content'
import { getCollectionByFilePath, generateIdFromFsPath, generateRecordDeletion, generateRecordInsert, generateFsPathFromId, getCollectionById } from './utils/collection'
import { applyCollectionSchema, isDocumentMatchingContent, documentFromContent, contentFromDocument, areDocumentsEqual, pickReservedKeysFromDocument, cleanDataKeys, keptHiddenKeys, sanitizeDocumentTree, markdownRootFromComarkTree, isComarkTree, ensureComarkBody } from './utils/document'
import { getHostStyles, getSidebarWidth, adjustFixedElements } from './utils/sidebar'
import { highlightSection, clearSectionHighlight, showHoverOutline, setHoverLabel, clearHoverOutline } from './utils/section-highlight'
import { previewDocument } from './utils/preview-document'
import { resolvePageElements, describePageTarget, caretOffsetIn, rectInTopWindow, targetElement, textFingerprint, type PageSelectPayload, type PageTarget } from './utils/page-click'
import type { StudioHost, StudioUser, DatabaseItem, MediaItem, Repository } from 'nuxt-studio/app'
import type { RouteLocationNormalized, Router } from 'vue-router'
// @ts-expect-error queryCollection is not defined in .nuxt/imports.d.ts
import { clearError, getAppManifest, queryCollection, queryCollectionItemSurroundings, queryCollectionNavigation, queryCollectionSearchSections, useRuntimeConfig } from '#imports'
import { collections } from '#content/preview'
import { publicAssetsStorage, externalAssetsStorage } from '#build/studio-assets'
import { useHostMeta } from './composables/useMeta'
import { assignComponentsToGroups } from './utils/componentGroups'
import { generateIdFromFsPath as generateMediaIdFromFsPath, mediaItemFieldsFromKey } from './utils/media'
import { VIRTUAL_MEDIA_COLLECTION_NAME } from './utils/constants'
import { getCollectionSourceById } from './utils/source'
import { kebabCase } from 'scule'

const serviceWorkerVersion = 'v0.0.5'

function getLocalColorMode(): 'light' | 'dark' {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

export function useStudioHost(user: StudioUser, repository: Repository): StudioHost {
  let localDatabaseAdapter: ContentDatabaseAdapter | null = null
  let colorMode = getLocalColorMode()

  const isMounted = ref(false)
  const meta = useHostMeta()

  function useNuxtApp() {
    return window.useNuxtApp!()
  }

  function useRouter() {
    return useNuxtApp().$router as unknown as Router
  }

  function useContent() {
    const $content = useNuxtApp().$content as { loadLocalDatabase: () => ContentDatabaseAdapter } || {}
    return {
      ...$content,
      queryCollection,
      queryCollectionItemSurroundings,
      queryCollectionNavigation,
      queryCollectionSearchSections,
      collections,
    }
  }

  function useContentDatabaseAdapter(collection: string): DatabaseAdapter {
    return localDatabaseAdapter!(collection)
  }

  function useContentCollections(): Record<string, CollectionInfo> {
    return Object.fromEntries(
      Object.entries(useContent().collections).filter(([, collection]) => {
        if (!collection.source.length || collection.source.some((source: CollectionSource) => source.repository || (source as unknown as { _custom: boolean })._custom)) {
          return false
        }
        return true
      }),
    )
  }

  function useContentCollectionQuery(collection: string) {
    return useContent().queryCollection(collection)
  }

  const studioConfig = useRuntimeConfig().public.studio
  // Elkedai fork: editor-hidden keys that must survive sanitizeDocumentTree (e.g. pageId)
  const sanitizeOptions = { keepKeys: keptHiddenKeys(studioConfig.elkedai) }
  let shellOffsets: { left: number, top: number } | null = null
  let lastHighlight: [string, number, number, string] | null = null
  /** Document the page click/hover listeners are bound to (page itself or device preview iframe). */
  let pageListenersDocument: Document | null = null
  let hoveredElement: Element | null = null
  const aiConfig = studioConfig.ai
  const mediaConfig = studioConfig.media

  let cachedHighlightColor: string | null = null
  /** Brand colour for outlines, resolved once (config does not change during a session). */
  function highlightColor(): string {
    if (cachedHighlightColor) return cachedHighlightColor
    const brand = studioConfig.elkedai?.brandColor
    if (typeof brand !== 'string' || !CSS.supports('color', brand)) return (cachedHighlightColor = '#111827')
    // Resolve named/hsl colours to rgb() so the label text colour can be picked by contrast.
    const probe = document.createElement('span')
    probe.style.color = brand
    document.body.appendChild(probe)
    const resolved = getComputedStyle(probe).color
    probe.remove()
    return (cachedHighlightColor = resolved || brand)
  }

  /**
   * Stored bodies for hover labels, per content id. Dropped when the site's data refreshes
   * (`app:data:refresh`: dev HMR content updates and production re-renders after a draft
   * change) and when a document is written or deleted through the host.
   */
  const hoverBodies = new Map<string, Promise<unknown>>()

  function fsPathFromContentId(id: string): string {
    const collection = getCollectionById(id, useContentCollections())
    const source = getCollectionSourceById(id, collection.source)
    return generateFsPathFromId(id, source!)
  }

  // Click-to-edit: a click on a labelled element of the page opens that spot in the editor
  // (hook `studio:page:select`, handled by the Studio app). Unlabelled elements (header, menu,
  // footer, form fields) and modified/non-primary clicks pass through untouched.
  function onPageClick(event: MouseEvent) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const start = event.target as Element | null
    if (!start || typeof start.closest !== 'function') return
    const found = resolvePageElements(start)
    if (!found) return
    const { target } = found
    let fsPath: string
    try {
      fsPath = fsPathFromContentId(target.fileId)
    }
    catch (error) {
      console.warn('[nuxt-studio] click-to-edit: no file for', target.fileId, error)
      return
    }
    event.preventDefault()
    event.stopPropagation()

    const element = targetElement(found)
    // Caret offset only for text: slot text (relative to the slot wrapper) and prose nodes
    // (relative to the element that supplied the path). Prop fields (image, button) get none.
    const offsetContainer = target.field
      ? (target.field.startsWith('slot:') ? found.field : undefined)
      : found.node
    const offset = offsetContainer ? caretOffsetIn(offsetContainer, event.clientX, event.clientY) : undefined
    const text = textFingerprint(offsetContainer)
    const payload: PageSelectPayload = {
      fsPath,
      path: target.path,
      ...(target.field ? { field: target.field } : {}),
      ...(offset !== undefined ? { offset } : {}),
      ...(text !== undefined ? { text } : {}),
      ...(target.link ? { link: target.link, base: element.ownerDocument.baseURI } : {}),
      rect: rectInTopWindow(element),
    }
    clearHoverOutline()
    hoveredElement = null
    // @ts-expect-error studio:page:select is not defined in types
    useNuxtApp().hooks.callHook('studio:page:select', payload)
  }

  async function hoverLabel(target: PageTarget, element: Element): Promise<string> {
    const components = meta.components.list.value
    let body = hoverBodies.get(target.fileId)
    if (!body) {
      const collection = getCollectionById(target.fileId, useContentCollections())
      const query: Promise<unknown> = useContentCollectionQuery(collection.name).where('id', '=', target.fileId).first()
        .then((item: { body?: unknown } | null) => item?.body)
      hoverBodies.set(target.fileId, query)
      // A failed lookup is not cached.
      query.catch(() => hoverBodies.delete(target.fileId))
      body = query
    }
    return describePageTarget(await body, target.path, target.field, components, element.tagName)
  }

  function onPageHover(event: MouseEvent) {
    const start = event.target as Element | null
    const found = start && typeof start.closest === 'function' ? resolvePageElements(start) : null
    if (!found) {
      clearHoverOutline()
      hoveredElement = null
      return
    }
    const { target } = found
    const element = targetElement(found)
    if (element === hoveredElement) return
    hoveredElement = element
    // Readable fallback right away; the block/field names follow from the stored body.
    showHoverOutline(element, describePageTarget(undefined, target.path, target.field, [], element.tagName), highlightColor())
    hoverLabel(target, element)
      .then(label => setHoverLabel(element, label))
      // Keep the fallback label, but say why.
      .catch(error => console.warn('[nuxt-studio] click-to-edit hover label', error))
  }

  function onPageLeave() {
    clearHoverOutline()
    hoveredElement = null
  }

  /** Binds to the current preview document once; moves along when that document changes. */
  function bindPageListeners() {
    const target = previewDocument()
    if (target === pageListenersDocument) return
    unbindPageListeners()
    target.addEventListener('click', onPageClick, true)
    target.addEventListener('mouseover', onPageHover, true)
    target.documentElement.addEventListener('mouseleave', onPageLeave)
    pageListenersDocument = target
  }

  function unbindPageListeners() {
    if (pageListenersDocument) {
      pageListenersDocument.removeEventListener('click', onPageClick, true)
      pageListenersDocument.removeEventListener('mouseover', onPageHover, true)
      pageListenersDocument.documentElement?.removeEventListener('mouseleave', onPageLeave)
    }
    pageListenersDocument = null
    clearHoverOutline()
    hoveredElement = null
  }

  const host: StudioHost = {
    meta: {
      dev: false,
      media: mediaConfig,
      git: studioConfig.git,
      ai: {
        enabled: aiConfig?.enabled ?? false,
        experimental: {
          collectionContext: aiConfig?.experimental?.collectionContext ?? false,
        },
        context: {
          collectionName: aiConfig.context.collectionName,
          contentFolder: aiConfig.context.contentFolder,
        },
      },
      editor: {
        components: {
          hasNuxtUI: meta.components.hasNuxtUI,
          get: () => meta.components.list.value,
          getGroups: (fallbackLabel: string) => {
            if (meta.components.groups.value.length === 0) return []
            return assignComponentsToGroups(
              meta.components.list.value,
              meta.components.groups.value,
              meta.components.ungrouped.value,
              fallbackLabel,
            )
          },
        },
        commands: studioConfig.commands ?? { exclude: [] },
        suggestion: studioConfig.suggestion ?? { limit: 200 },
        iconLibraries: studioConfig.iconLibraries,
        get highlightTheme() { return meta.highlightTheme.value! },
        get markdown() { return meta.markdownConfig.value },
      },
      defaultLocale: studioConfig.i18n?.defaultLocale || 'en',
      elkedai: studioConfig.elkedai ?? {},
    },
    on: {
      routeChange: (fn: (to: RouteLocationNormalized, from: RouteLocationNormalized) => void) => {
        const router = useRouter()
        router?.afterEach?.((to, from) => {
          fn(to, from)
        })
      },
      mounted: (fn: () => void) => ensure(() => isMounted.value, 400).then(fn),
      beforeUnload: (fn: (event: BeforeUnloadEvent) => void) => {
        host.ui.deactivateStudio()
        ensure(() => isMounted.value).then(() => {
          window.addEventListener('beforeunload', fn)
        })
      },
      colorModeChange: (fn: (colorMode: 'light' | 'dark') => void) => {
        // Watch for changes to the color mode
        const localColorModeObserver = new MutationObserver(() => {
          colorMode = getLocalColorMode()
          fn(colorMode)
        })
        localColorModeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class'],
        })
      },
      manifestUpdate: (fn: (id: string) => void) => {
        useNuxtApp().hooks.hookOnce('app:manifest:update', meta => fn(meta!.id))
      },
      documentUpdate: (_fn: (id: string, type: 'remove' | 'update') => void) => {
        // no operation
      },
      mediaUpdate: (_fn: (id: string, type: 'remove' | 'update') => void) => {
        // no operation
      },
      requestDocumentEdit: (fn: (fsPath: string) => void) => {
        // @ts-expect-error studio:document:edit is not defined in types
        useNuxtApp().hooks.hook('studio:document:edit', fn)
      },
      requestPageSelect: (fn: (payload: PageSelectPayload) => void) => {
        // @ts-expect-error studio:page:select is not defined in types
        useNuxtApp().hooks.hook('studio:page:select', fn)
      },
    },
    ui: {
      colorMode,
      activateStudio: () => {
        document.body.setAttribute('data-studio-active', 'true')
      },
      deactivateStudio: () => {
        unbindPageListeners()
        clearSectionHighlight()
        document.body.removeAttribute('data-studio-active')
        host.ui.collapseSidebar()
        host.ui.updateStyles()
      },
      expandSidebar: () => {
        document.body.setAttribute('data-expand-sidebar', 'true')
        host.ui.updateStyles()
      },
      collapseSidebar: () => {
        document.body.removeAttribute('data-expand-sidebar')
        host.ui.updateStyles()
      },
      // Elkedai: outline the site section of the block being edited (studio.elkedai.highlight).
      // In the device preview the outline goes on the page in its iframe.
      highlightSection: (fsPath: string, index: number, count: number, label: string) => {
        lastHighlight = [fsPath, index, count, label]
        const collectionInfo = getCollectionByFilePath(fsPath, useContentCollections())
        if (!collectionInfo) {
          clearSectionHighlight()
          return
        }
        const id = generateIdFromFsPath(fsPath, collectionInfo)
        const target = previewDocument()
        const resolveWrapper = () => Array.from(target.querySelectorAll('[data-content-id]'))
          .find(el => el.getAttribute('data-content-id') === id) ?? null
        highlightSection(resolveWrapper, index, count, label, highlightColor(), target)
      },
      clearSectionHighlight: () => {
        lastHighlight = null
        clearSectionHighlight()
      },
      // The site moved to another document (device preview opened, closed or loaded a page): outline again there.
      // Also moves the click-to-edit listeners along.
      refreshSectionHighlight: () => {
        bindPageListeners()
        if (lastHighlight) host.ui.highlightSection(...lastHighlight)
      },
      // Elkedai shell: offsets of the site (main nav + panel, top bar), or null for the plain sidebar.
      setShellOffsets: (offsets: { left: number, top: number } | null) => {
        shellOffsets = offsets
        host.ui.updateStyles()
      },
      updateStyles: () => {
        const hostStyles = getHostStyles(shellOffsets)
        const styles: string = Object.keys(hostStyles).map((selector) => {
          const styleText = Object.entries(hostStyles[selector]!).map(([key, value]) => `${kebabCase(key)}: ${value}`).join(';')
          return `${selector} { ${styleText} }`
        }).join('')

        let styleElement = document.querySelector('[data-studio-style]')
        if (!styleElement) {
          styleElement = document.createElement('style')
          styleElement.setAttribute('data-studio-style', '')
          document.head.appendChild(styleElement)
        }
        styleElement.textContent = styles

        const isSidebarExpanded = document.body.hasAttribute('data-expand-sidebar')
        adjustFixedElements(
          isSidebarExpanded ? (shellOffsets?.left ?? getSidebarWidth()) : 0,
          isSidebarExpanded ? (shellOffsets?.top ?? 0) : 0,
        )
      },
    },
    repository,
    user: {
      get: () => user,
    },
    document: {
      db: {
        get: async (fsPath: string): Promise<DatabaseItem | undefined> => {
          const collectionInfo = getCollectionByFilePath(fsPath, useContentCollections())
          if (!collectionInfo) {
            throw new Error(`Collection not found for fsPath: ${fsPath}`)
          }

          const id = generateIdFromFsPath(fsPath, collectionInfo)
          const item = await useContentCollectionQuery(collectionInfo.name).where('id', '=', id).first()

          // item.meta = {}

          if (!item) {
            return undefined
          }

          return ensureComarkBody(sanitizeDocumentTree({ ...item, fsPath }, collectionInfo, sanitizeOptions))
        },
        list: async (): Promise<DatabaseItem[]> => {
          const collections = Object.values(useContentCollections()).filter(collection => collection.name !== 'info')
          const documentsByCollection = await Promise.all(collections.map(async (collection) => {
            const documents = await useContentCollectionQuery(collection.name).all() as DatabaseItem[]

            return documents.map((document) => {
              const source = getCollectionSourceById(document.id, collection.source)
              const fsPath = generateFsPathFromId(document.id, source!)

              return ensureComarkBody(sanitizeDocumentTree({ ...document, fsPath }, collection, sanitizeOptions))
            })
          }))

          return documentsByCollection.flat()
        },
        create: async (fsPath: string, content: string) => {
          const existingDocument = await host.document.db.get(fsPath)
          if (existingDocument) {
            throw new Error(`Cannot create document with fsPath "${fsPath}": document already exists.`)
          }

          const collectionInfo = getCollectionByFilePath(fsPath, useContentCollections())
          if (!collectionInfo) {
            throw new Error(`Collection not found for fsPath: ${fsPath}`)
          }

          const id = generateIdFromFsPath(fsPath, collectionInfo!)
          const generateOptions = { collectionType: collectionInfo.type, compress: true }
          const document = await documentFromContent(id, content, generateOptions)
          const normalizedDocument = applyCollectionSchema(id, collectionInfo, document!)

          await host.document.db.upsert(fsPath, normalizedDocument)

          return ensureComarkBody(sanitizeDocumentTree({ ...normalizedDocument, fsPath }, collectionInfo, sanitizeOptions))
        },
        upsert: async (fsPath: string, document: CollectionItemBase) => {
          const collectionInfo = getCollectionByFilePath(fsPath, useContentCollections())
          if (!collectionInfo) {
            throw new Error(`Collection not found for fsPath: ${fsPath}`)
          }

          const id = generateIdFromFsPath(fsPath, collectionInfo)
          hoverBodies.delete(id)

          // Convert MarkdownDocument body back to MarkdownRoot before storing in DB
          const body = (document as DatabaseItem).body
          const documentToStore = isComarkTree(body)
            ? { ...document, body: markdownRootFromComarkTree(body) as unknown }
            : document

          const normalizedDocument = applyCollectionSchema(id, collectionInfo, documentToStore)

          await useContentDatabaseAdapter(collectionInfo.name).exec(generateRecordDeletion(collectionInfo, id))
          await useContentDatabaseAdapter(collectionInfo.name).exec(generateRecordInsert(collectionInfo, normalizedDocument))
        },
        delete: async (fsPath: string) => {
          const collection = getCollectionByFilePath(fsPath, useContentCollections())
          if (!collection) {
            throw new Error(`Collection not found for fsPath: ${fsPath}`)
          }

          const id = generateIdFromFsPath(fsPath, collection)
          hoverBodies.delete(id)

          await useContentDatabaseAdapter(collection.name).exec(generateRecordDeletion(collection, id))
        },
      },
      utils: {
        areEqual: async (document1: DatabaseItem, document2: DatabaseItem) => areDocumentsEqual(document1, document2),
        isMatchingContent: async (content: string, document: DatabaseItem) => isDocumentMatchingContent(content, document),
        pickReservedKeys: (document: DatabaseItem) => pickReservedKeysFromDocument(document),
        cleanDataKeys: (document: DatabaseItem) => cleanDataKeys(document),
        ensureComarkBody: (document: DatabaseItem) => ensureComarkBody(document),
        detectActives: () => {
          // TODO: introduce a new convention to detect data contents [data-content-id!]
          const wrappers = document.querySelectorAll('[data-content-id]')
          return Array.from(wrappers).map((wrapper) => {
            const id = wrapper.getAttribute('data-content-id')!
            const title = id.split(/[/:]/).pop() || id

            const collection = getCollectionById(id, useContentCollections())

            const source = getCollectionSourceById(id, collection.source)

            const fsPath = generateFsPathFromId(id, source!)

            return {
              fsPath,
              title,
            }
          })
        },
      },
      generate: {
        documentFromContent: async (id: string, content: string) => {
          const collection = getCollectionById(id, useContentCollections())

          const generateOptions = { collectionType: collection.type, compress: true }
          return await documentFromContent(id, content, generateOptions)
        },
        contentFromDocument: async (document: DatabaseItem) => contentFromDocument(document),
      },
    },
    media: (() => {
      // Helper to select appropriate storage based on config
      const getStorage = () => (host.meta.media?.external ? externalAssetsStorage : publicAssetsStorage)!

      return {
        get: async (fsPath: string): Promise<MediaItem> => {
          return await getStorage().getItem(generateMediaIdFromFsPath(fsPath)) as MediaItem
        },
        list: async (): Promise<MediaItem[]> => {
          const keys = await getStorage().getKeys()
          // production's pre-baked storage keys carry the collection prefix; dev/external keys don't
          const collectionPrefix = new RegExp(`^${VIRTUAL_MEDIA_COLLECTION_NAME}:`)
          return keys.map((key: string): MediaItem => {
            const rawKey = key.replace(collectionPrefix, '')
            return mediaItemFieldsFromKey(rawKey)
          })
        },
        upsert: async (fsPath: string, media: MediaItem) => {
          const id = generateMediaIdFromFsPath(fsPath)
          await getStorage().setItem(id, { ...media, id })
        },
        delete: async (fsPath: string) => {
          const id = generateMediaIdFromFsPath(fsPath)
          await getStorage().removeItem(id)
        },
      }
    })(),

    app: {
      getManifestId: async () => {
        const manifest = await getAppManifest()
        return manifest!.id
      },
      requestRerender: async () => {
        if (useNuxtApp().payload.error) {
          await clearError({ redirect: `?t=${Date.now()}` })
        }
        useNuxtApp().hooks.callHookParallel('app:data:refresh')
      },
      navigateTo: (path: string) => {
        useRouter().push(path)
      },
      getCurrentRoute: () => useRouter().currentRoute.value,
      registerServiceWorker: () => {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.register(`/sw.js?${serviceWorkerVersion}`)
        }
      },
      unregisterServiceWorker: () => {
        if ('serviceWorker' in navigator) {
          navigator.serviceWorker.getRegistrations().then((regs) => {
            regs.forEach((reg) => {
              // This is the URL you used in navigator.serviceWorker.register('/my-sw.js')
              const scriptURL = reg.active?.scriptURL
                || reg.waiting?.scriptURL
                || reg.installing?.scriptURL

              // Check for exact match or contains
              if (scriptURL && scriptURL.endsWith(`/sw.js?${serviceWorkerVersion}`)) {
                reg.unregister()
              }
            })
          })
        }
      },
    },
    collection: {
      getByFsPath: (fsPath: string) => getCollectionByFilePath(fsPath, useContentCollections()),
      list: () => Object.values(useContentCollections()),
    },
  }

  ;(async () => {
    host.ui.activateStudio()
    ;(window as unknown as { __nuxtStudioLabels?: boolean }).__nuxtStudioLabels = true
    window.dispatchEvent(new Event('nuxt-studio:labels'))
    // TODO: ensure logic is enough and all collections are registerded
    ensure(() => useContent().queryCollection !== void 0, 500)
      // .then(() => useContentCollectionQuery("docs").first())
      .then(() => ensure(() => useContent().loadLocalDatabase !== void 0))
      .then(() => useContent().loadLocalDatabase())
      .then((_localDatabaseAdapter) => {
        localDatabaseAdapter = _localDatabaseAdapter
        isMounted.value = true
      }).then(() => {
        return meta.fetch()
      })

    bindPageListeners()
    useNuxtApp().hooks.hook('app:data:refresh', () => hoverBodies.clear())
    // Initialize styles
    host.ui.updateStyles()
  })()

  return host
}
