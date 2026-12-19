/**
 * Elkedai fork (`studio.elkedai.pageIds`): internal links are stored as `/_p/<pageId>[#…|?…]`.
 * Same ref contract as the site's shared/content/page-links.ts. Editors never see the raw ref.
 */
import { PAGE_ID_PATTERN } from './page-id'

export type PageOption = { pageId: string, title: string, path: string }

export type LinkDescription
  = | { kind: 'page', page: PageOption, suffix: string }
    | { kind: 'missing', pageId: string }
    | { kind: 'url', url: string }
    | { kind: 'empty' }

const REF_PREFIX = '/_p/'

export function toPageRef(pageId: string, suffix = ''): string {
  return `${REF_PREFIX}${pageId}${suffix}`
}

export function parsePageRef(to: string): { pageId: string, suffix: string } | null {
  if (!to.startsWith(REF_PREFIX)) return null
  const rest = to.slice(REF_PREFIX.length)
  const cut = rest.search(/[#?]/)
  const pageId = cut === -1 ? rest : rest.slice(0, cut)
  const suffix = cut === -1 ? '' : rest.slice(cut)
  return PAGE_ID_PATTERN.test(pageId) ? { pageId, suffix } : null
}

export function describeLink(value: string, pages: PageOption[]): LinkDescription {
  if (typeof value !== 'string' || value.trim() === '') return { kind: 'empty' }
  const ref = parsePageRef(value)
  if (!ref) return { kind: 'url', url: value }
  const page = pages.find(p => p.pageId === ref.pageId)
  return page ? { kind: 'page', page, suffix: ref.suffix } : { kind: 'missing', pageId: ref.pageId }
}

/** Link text to insert for an empty selection: page title for an internal link, the URL otherwise. Never a raw ref. */
export function linkInsertText(href: string, pages: PageOption[]): string {
  const d = describeLink(href, pages)
  if (d.kind === 'page') return d.page.title
  if (d.kind === 'url') return d.url
  return ''
}

/** URL to open in a new window: current page path (+ suffix) for an internal link; null when nothing can be opened. */
export function linkOpenTarget(href: string, pages: PageOption[]): string | null {
  const d = describeLink(href, pages)
  if (d.kind === 'page') return `${d.page.path}${d.suffix}`
  if (d.kind === 'url') return d.url
  return null
}

/** Text an editor typed that is stored as-is: absolute/external URL, anchor or site path. */
export function isTypedUrl(text: string): boolean {
  return /^(?:https?:\/\/|mailto:|tel:|#|\/)/i.test(text.trim())
}

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('nl')
const collator = new Intl.Collator('nl', { sensitivity: 'base' })

export function searchPages(query: string, pages: PageOption[], limit = 20): PageOption[] {
  const q = fold(query.trim())
  if (!q) return [...pages].sort((a, b) => collator.compare(a.title, b.title)).slice(0, limit)
  const byTitle: PageOption[] = []
  const byPath: PageOption[] = []
  for (const page of pages) {
    if (fold(page.title).includes(q)) byTitle.push(page)
    else if (fold(page.path).includes(q)) byPath.push(page)
  }
  return [...byTitle, ...byPath].slice(0, limit)
}

type ItemLike = { fsPath?: string, [key: string]: unknown }
type DraftLike = { fsPath: string, status: string, modified?: ItemLike }

/** Page options from db items merged with drafts (deleted drafts dropped), for the `pages` and `posts` collections. */
export function pageOptionsFrom(dbItems: ItemLike[], drafts: DraftLike[], collectionOf: (fsPath: string) => string | undefined): PageOption[] {
  const byPath = new Map<string, ItemLike>()
  for (const item of dbItems) if (item.fsPath) byPath.set(item.fsPath, item)
  for (const draft of drafts) {
    if (draft.status === 'deleted') byPath.delete(draft.fsPath)
    else if (draft.modified) byPath.set(draft.fsPath, draft.modified)
  }
  const out: PageOption[] = []
  for (const [fsPath, item] of byPath) {
    const collection = collectionOf(fsPath)
    if (collection !== 'pages' && collection !== 'posts') continue
    const { pageId, title, path } = item
    if (typeof pageId !== 'string' || !PAGE_ID_PATTERN.test(pageId) || typeof path !== 'string') continue
    out.push({ pageId, title: typeof title === 'string' && title.trim() ? title : path, path })
  }
  return out
}
