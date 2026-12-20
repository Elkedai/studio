/**
 * Elkedai fork (`studio.elkedai.pageIds`): fixed `pageId` in the frontmatter of pages and blog posts, so internal
 * links survive slug changes. Id format and generator come from the content kern.
 */
import { newPageId } from '../../../module/src/runtime/content/shared/page-id'

// One source for the id format: the content kern (also used by the site and the module).
export { PAGE_ID_PATTERN, newPageId } from '../../../module/src/runtime/content/shared/page-id'

const FRONTMATTER = /^---(\r?\n)(?:([\s\S]*?)\r?\n)?---(?=\r?\n|$)/

/** Sets `pageId` as the first frontmatter key, where Studio writes it (generate.ts `pageIdFirst`), replacing an
 *  existing one; creates frontmatter when missing. */
export function withPageId(markdown: string, pageId: string = newPageId()): string {
  const fm = markdown.match(FRONTMATTER)
  if (!fm) {
    const nl = markdown.includes('\r\n') ? '\r\n' : '\n'
    return `---${nl}pageId: ${pageId}${nl}---${nl}${markdown}`
  }
  const nl = fm[1]!
  const lines = fm[2] === undefined ? [] : fm[2].split(/\r?\n/).filter(line => !/^pageId[ \t]*:/.test(line))
  lines.unshift(`pageId: ${pageId}`)
  return `---${nl}${lines.join(nl)}${nl}---` + markdown.slice(fm[0].length)
}

/** A duplicate must not share its source's id: a fresh one when the source has an id, else unchanged. */
export function freshPageIdForDuplicate(content: string): string {
  const fm = content.match(FRONTMATTER)
  if (!fm || !/^pageId:/m.test(fm[2] ?? '')) return content
  return withPageId(content)
}

/** Markdown pages with ids (paths relative to the content root): in `pages/`, in a Statamic-style collection
 *  (`collections/<collection>/<locale>/`), and directly in `blog/`. */
export function wantsPageId(fsPath: string): boolean {
  const path = fsPath.replace(/^\/+/, '')
  if (!path.endsWith('.md')) return false
  if (path.startsWith('pages/') || /^collections\/[^/]+\/[^/]+\//.test(path)) return true
  return path.startsWith('blog/') && !path.slice('blog/'.length).includes('/')
}
