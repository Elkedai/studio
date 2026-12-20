/**
 * Elkedai fork (`studio.elkedai.content`/`pageIds`): fixed `pageId` in the frontmatter of pages and flat items, so
 * internal links (`/_p/<pageId>[#…|?…]`) survive slug changes. One source for the site, the Studio app and the module.
 */
import { routeFromContentPath, type SiteContentLayout } from './layout'

export const PAGE_ID_PATTERN = /^p_[a-z0-9]{10}$/

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'
// Largest multiple of 36 below 256: bytes at or above are rejected (no modulo bias).
const MAX_BYTE = 252
const ID_LENGTH = 10
const REF_PREFIX = '/_p/'

export function newPageId(): string {
  let out = ''
  while (out.length < ID_LENGTH) {
    const bytes = globalThis.crypto.getRandomValues(new Uint8Array(ID_LENGTH * 2))
    for (const b of bytes) {
      if (b < MAX_BYTE && out.length < ID_LENGTH) out += ALPHABET[b % ALPHABET.length]
    }
  }
  return `p_${out}`
}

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

export function resolveLink(to: string, paths: ReadonlyMap<string, string>): string {
  const ref = parsePageRef(to)
  if (!ref) return to
  const path = paths.get(ref.pageId)
  return path === undefined ? to : `${path}${ref.suffix}`
}

export interface ContentTextFile { fsPath: string, text: string }

/** A `pageId: <value>` frontmatter line; value double-, single- or unquoted. */
export const PAGE_ID_LINE = /^pageId:[ \t]*(?:(?:"([^"]*)"|'([^']*)'|(\S+))[ \t]*)?$/

/** Raw `pageId` from the frontmatter of a page or flat item (not validated), or null for any other file. */
export function pageIdOf(layout: SiteContentLayout, file: ContentTextFile): string | null {
  if (routeFromContentPath(layout, file.fsPath) === null) return null
  const fm = file.text.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/)
  if (!fm) return null
  for (const line of fm[1]!.split(/\r?\n/)) {
    const m = line.match(PAGE_ID_LINE)
    if (m) return (m[1] ?? m[2] ?? m[3]) || null
  }
  return null
}
