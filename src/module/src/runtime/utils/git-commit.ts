import { checkRepoPath } from './git-paths'

/**
 * Elkedai fork: validation and commit metadata for server-side commits (`studio.elkedai.serverGit`).
 * Shapes mirror the Studio app's `RawFile` / `DraftStatus` (src/app/src/types), redeclared here because the
 * module's server code cannot import runtime values from the app bundle.
 */
export type CommitFileStatus = 'created' | 'updated' | 'deleted' | 'pristine'

export interface CommitFile {
  path: string
  content: string | null
  status: CommitFileStatus
  encoding?: 'utf-8' | 'base64'
}

export const COMMIT_LIMITS = { messageLength: 2000, files: 200, bodyBytes: 25 * 1024 * 1024 }

const STATUSES = new Set<string>(['created', 'updated', 'deleted', 'pristine'])
const ENCODINGS = new Set<string>(['utf-8', 'base64'])
const STUDIO_COAUTHOR = 'Co-authored-by: Studio <noreply@nuxt.studio>'

export class GitRequestError extends Error {
  constructor(public status: number, message: string) {
    super(message)
    this.name = 'GitRequestError'
  }
}

function refuse(message: string): never {
  throw new GitRequestError(422, message)
}

/** The commit request from the browser, checked; pristine files dropped. Throws GitRequestError (422). */
export function validateCommitRequest(body: unknown): { message: string, files: CommitFile[] } {
  if (!body || typeof body !== 'object') refuse('Invalid request')
  const { message, files } = body as { message?: unknown, files?: unknown }

  if (typeof message !== 'string' || !message.trim()) refuse('Commit message is required')
  if (message.length > COMMIT_LIMITS.messageLength) refuse('Commit message is too long')
  if (!Array.isArray(files)) refuse('Files must be a list')
  if (files.length > COMMIT_LIMITS.files) refuse(`At most ${COMMIT_LIMITS.files} files per commit`)

  const checked: CommitFile[] = []
  for (const raw of files as unknown[]) {
    const { path, status, content, encoding } = (raw ?? {}) as Record<string, unknown>
    if (typeof path !== 'string' || !checkRepoPath(path)) refuse(`Path not allowed: ${String(path)}`)
    if (typeof status !== 'string' || !STATUSES.has(status)) refuse(`Unknown status for ${path}`)
    if (encoding !== undefined && (typeof encoding !== 'string' || !ENCODINGS.has(encoding))) refuse(`Unknown encoding for ${path}`)
    if (status === 'pristine') continue
    if (status !== 'deleted' && typeof content !== 'string') refuse(`Missing content for ${path}`)

    checked.push({
      path,
      status: status as CommitFileStatus,
      content: status === 'deleted' ? null : content as string,
      encoding: (encoding as CommitFile['encoding']) ?? 'utf-8',
    })
  }

  if (!checked.length) refuse('Nothing to commit')
  return { message, files: checked }
}

/** Commit author: the token owner's GitHub noreply address, so every commit links to the bot account. */
export function noreplyAuthor(user: { id: number, login: string, name?: string | null }): { name: string, email: string } {
  return { name: user.name || user.login, email: `${user.id}+${user.login}@users.noreply.github.com` }
}

/** Strip characters that could break or forge a trailer line. */
function trailerValue(value: string): string {
  return value.replace(/[\r\n<>]/g, ' ').trim()
}

/** The message with the editor (from the server session) and Studio as co-authors. */
export function commitMessage(message: string, editor: { name: string, email: string }): string {
  const coAuthor = `Co-authored-by: ${trailerValue(editor.name || editor.email)} <${trailerValue(editor.email)}>`
  return `${message}\n\n${coAuthor}\n${STUDIO_COAUTHOR}`
}

/**
 * Same-origin check on host only, like the site's own POST routes: behind a TLS-terminating proxy the server may see
 * `http` while the browser sends an `https` origin.
 */
export function originMatchesHost(origin: string | undefined, host: string): boolean {
  if (!origin || !host) return false
  try {
    return new URL(origin).host === host
  }
  catch {
    return false
  }
}
