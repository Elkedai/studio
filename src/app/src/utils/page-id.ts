/**
 * Elkedai fork (`studio.elkedai.pageIds`): fixed `pageId` in the frontmatter of pages and blog posts, so internal
 * links survive slug changes. Same format as the site's shared/content/page-links.ts.
 */
export const PAGE_ID_PATTERN = /^p_[a-z0-9]{10}$/

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789'
// Largest multiple of 36 below 256: bytes at or above are rejected (no modulo bias).
const MAX_BYTE = 252
const ID_LENGTH = 10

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

const FRONTMATTER = /^---(\r?\n)(?:([\s\S]*?)\r?\n)?---(?=\r?\n|$)/
const TOP_LEVEL_KEY = /^([a-z_][\w-]*)[ \t]*:/i

/**
 * Index to insert `pageId` at, matching Studio's own output (title first, then the other keys sorted, like
 * @nuxt/content's table columns): before the first top-level key after `pageId`, else at the end.
 */
export function pageIdInsertIndex(lines: string[]): number {
  const at = lines.findIndex((line) => {
    const key = line.match(TOP_LEVEL_KEY)?.[1]
    return key !== undefined && key !== 'title' && key > 'pageId'
  })
  return at === -1 ? lines.length : at
}

/** Sets `pageId` where Studio writes it (replacing an existing one); creates frontmatter when missing. */
export function withPageId(markdown: string, pageId: string = newPageId()): string {
  const fm = markdown.match(FRONTMATTER)
  if (!fm) {
    const nl = markdown.includes('\r\n') ? '\r\n' : '\n'
    return `---${nl}pageId: ${pageId}${nl}---${nl}${markdown}`
  }
  const nl = fm[1]!
  const lines = fm[2] === undefined ? [] : fm[2].split(/\r?\n/).filter(line => !/^pageId[ \t]*:/.test(line))
  lines.splice(pageIdInsertIndex(lines), 0, `pageId: ${pageId}`)
  return `---${nl}${lines.join(nl)}${nl}---` + markdown.slice(fm[0].length)
}

/** A duplicate must not share its source's id: a fresh one when the source has an id, else unchanged. */
export function freshPageIdForDuplicate(content: string): string {
  const fm = content.match(FRONTMATTER)
  if (!fm || !/^pageId:/m.test(fm[2] ?? '')) return content
  return withPageId(content)
}

/** Only markdown in `pages/` and directly in `blog/` (paths relative to the content root) are pages with ids. */
export function wantsPageId(fsPath: string): boolean {
  const path = fsPath.replace(/^\/+/, '')
  if (!path.endsWith('.md')) return false
  if (path.startsWith('pages/')) return true
  return path.startsWith('blog/') && !path.slice('blog/'.length).includes('/')
}
