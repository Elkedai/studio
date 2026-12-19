import { hasProtocol } from 'ufo'

/**
 * Elkedai fork: ids that are not a plain path of this site (`https://…`, `file:`, `//host`, backslashes). Without
 * external media these must never be fetched: that would let any session holder make the server read internal
 * URLs (SSRF).
 */
export function isForeignImageId(id: string): boolean {
  return hasProtocol(id, { acceptRelative: true, strict: false }) || id.includes('\\') || /^\s*\/\//.test(id)
}
